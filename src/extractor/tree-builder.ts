/**
 * Document Tree Builder
 *
 * Processes multiple Markdown files into a unified document tree.
 * - Fault isolation: one file's failure doesn't stop others
 * - 50% failure threshold: stops if majority fail
 * - Internal link resolution and normalization
 */

import { readFile } from 'node:fs/promises';
import { join, dirname, resolve, extname } from 'node:path';
import { extractDocument, type ExtractionError } from './index.js';
import {
  discoverMarkdownFiles,
  type DiscoveredFile,
  type DiscoveryOptions,
} from './discovery.js';
import type { IRDocument, IRSection, IRContentNode, IRLink } from '../ir/types.js';

// =============================================================================
// Types
// =============================================================================

/** Result of processing a single file */
export interface FileResult {
  /** The discovered file metadata */
  file: DiscoveredFile;
  /** Extracted document (if successful) */
  document?: IRDocument;
  /** Extraction error (if failed) */
  error?: ExtractionError;
}

/** Statistics from tree building */
export interface BuildStats {
  /** Total files discovered */
  totalFiles: number;
  /** Successfully processed files */
  successCount: number;
  /** Failed files */
  failureCount: number;
  /** Failure rate (0-1) */
  failureRate: number;
  /** Total word count across all documents */
  totalWordCount: number;
  /** Total section count */
  totalSections: number;
  /** Whether processing was aborted due to high failure rate */
  aborted: boolean;
}

/** Options for tree building */
export interface BuildOptions extends DiscoveryOptions {
  /** Failure threshold (0-1). Processing stops if exceeded. Default: 0.5 */
  failureThreshold?: number;
  /** Minimum files before threshold applies. Default: 5 */
  minFilesForThreshold?: number;
  /** Whether to resolve internal links. Default: true */
  resolveLinks?: boolean;
  /** Internal domains for link classification */
  internalDomains?: string[];
}

/** Result of building a document tree */
export interface BuildResult {
  /** Root document containing all sections */
  root: IRDocument;
  /** Individual file results */
  fileResults: FileResult[];
  /** Build statistics */
  stats: BuildStats;
  /** Errors encountered during processing */
  errors: ExtractionError[];
}

// =============================================================================
// Error Types
// =============================================================================

export class ThresholdExceededError extends Error {
  constructor(
    public readonly stats: BuildStats
  ) {
    super(
      `Extraction aborted: ${(stats.failureRate * 100).toFixed(1)}% failure rate ` +
        `(${stats.failureCount}/${stats.totalFiles} files) exceeds threshold`
    );
    this.name = 'ThresholdExceededError';
  }
}

// =============================================================================
// Link Resolution
// =============================================================================

/**
 * Normalize an internal link URL
 *
 * Rules:
 * - Skip absolute URLs (domain-based internal links like https://react.dev/...)
 * - Remove .md extension
 * - Resolve relative paths (../, ./)
 * - Preserve anchors (#section)
 *
 * @param url - The link URL to normalize
 * @param currentPath - Path of the file containing the link
 * @returns Normalized URL
 */
export function normalizeInternalLink(url: string, currentPath: string): string {
  // Skip absolute URLs (these may be internal domain links like https://react.dev/...)
  if (/^(https?:)?\/\//.test(url)) {
    return url;
  }

  // Split off anchor
  const [path, anchor] = url.split('#');

  if (!path) {
    // Anchor-only link (e.g., #section)
    return url;
  }

  // Get directory of current file
  const currentDir = dirname(currentPath);

  // Resolve relative path
  const resolved = resolve(currentDir, path);

  // Remove .md extension
  const withoutExt = resolved.replace(/\.md$/i, '');

  // Convert to URL-style path (forward slashes)
  let normalized = withoutExt.replace(/\\/g, '/');

  // Remove leading slash for consistency
  if (normalized.startsWith('/')) {
    normalized = normalized.slice(1);
  }

  // Add back anchor if present
  if (anchor) {
    normalized += '#' + anchor;
  }

  return normalized;
}

/**
 * Resolve internal links in content nodes
 */
function resolveLinksInContent(
  content: IRContentNode[],
  currentPath: string
): void {
  for (const node of content) {
    if (node.type === 'paragraph') {
      for (const inline of node.inlines) {
        if (inline.type === 'link' && inline.isInternal) {
          inline.url = normalizeInternalLink(inline.url, currentPath);
        }
      }
    } else if (node.type === 'list') {
      for (const item of node.items) {
        resolveLinksInContent(item.content, currentPath);
      }
    } else if (node.type === 'blockquote') {
      resolveLinksInContent(node.content, currentPath);
    }
  }
}

/**
 * Resolve internal links in sections recursively
 */
function resolveLinksInSections(
  sections: IRSection[],
  currentPath: string
): void {
  for (const section of sections) {
    resolveLinksInContent(section.content, currentPath);
    resolveLinksInSections(section.children, currentPath);
  }
}

/**
 * Resolve all internal links in a document
 */
export function resolveDocumentLinks(
  document: IRDocument,
  filePath: string
): void {
  resolveLinksInSections(document.children, filePath);
}

// =============================================================================
// Section Counting
// =============================================================================

/**
 * Count sections recursively
 */
function countSections(sections: IRSection[]): number {
  let count = sections.length;
  for (const section of sections) {
    count += countSections(section.children);
  }
  return count;
}

// =============================================================================
// Tree Building
// =============================================================================

/**
 * Build a unified document tree from all Markdown files in a directory
 *
 * @param rootPath - Root directory containing documentation
 * @param options - Build options
 * @returns Build result with root document and statistics
 *
 * @throws ThresholdExceededError if failure rate exceeds threshold
 *
 * @example
 * ```typescript
 * const result = await buildDocumentTree('.cache/react/');
 *
 * console.log(`Processed ${result.stats.successCount} files`);
 * console.log(`Total words: ${result.stats.totalWordCount}`);
 *
 * if (result.errors.length > 0) {
 *   console.log('Errors:', result.errors.map(e => e.path));
 * }
 * ```
 */
export async function buildDocumentTree(
  rootPath: string,
  options: BuildOptions = {}
): Promise<BuildResult> {
  const {
    failureThreshold = 0.5,
    minFilesForThreshold = 5,
    resolveLinks = true,
    internalDomains = [],
    ...discoveryOptions
  } = options;

  // Discover all markdown files
  const files = await discoverMarkdownFiles(rootPath, discoveryOptions);

  const fileResults: FileResult[] = [];
  const errors: ExtractionError[] = [];
  const documents: IRDocument[] = [];

  let successCount = 0;
  let failureCount = 0;
  let totalWordCount = 0;
  let totalSections = 0;
  let aborted = false;

  // Process each file
  for (const file of files) {
    // Check threshold before processing
    const processed = successCount + failureCount;
    if (
      processed >= minFilesForThreshold &&
      failureCount / processed > failureThreshold
    ) {
      aborted = true;
      throw new ThresholdExceededError({
        totalFiles: files.length,
        successCount,
        failureCount,
        failureRate: failureCount / processed,
        totalWordCount,
        totalSections,
        aborted: true,
      });
    }

    // Read file content
    let content: string;
    try {
      content = await readFile(file.absolutePath, 'utf-8');
    } catch (readError) {
      failureCount++;
      const error: ExtractionError = {
        type: 'parse',
        message: `Failed to read file: ${(readError as Error).message}`,
        path: file.relativePath,
      };
      errors.push(error);
      fileResults.push({ file, error });
      continue;
    }

    // Extract document
    const result = extractDocument(content, file.relativePath, internalDomains);

    if (result.success) {
      const document = result.data;

      // Override document ID with the slug
      document.id = file.slug || 'root';

      // Resolve internal links
      if (resolveLinks) {
        resolveDocumentLinks(document, file.relativePath);
      }

      // Update stats
      successCount++;
      totalWordCount += document.wordCount;
      totalSections += countSections(document.children);

      documents.push(document);
      fileResults.push({ file, document });
    } else {
      failureCount++;
      errors.push(result.error);
      fileResults.push({ file, error: result.error });
    }
  }

  // Build combined root document
  const root = buildRootDocument(documents, rootPath);

  return {
    root,
    fileResults,
    stats: {
      totalFiles: files.length,
      successCount,
      failureCount,
      failureRate: files.length > 0 ? failureCount / files.length : 0,
      totalWordCount,
      totalSections,
      aborted,
    },
    errors,
  };
}

/**
 * Build root document from multiple documents
 *
 * Creates a hierarchical structure where each document becomes a top-level section.
 */
function buildRootDocument(
  documents: IRDocument[],
  rootPath: string
): IRDocument {
  // Calculate total word count
  const totalWordCount = documents.reduce((sum, doc) => sum + doc.wordCount, 0);

  // Convert each document to a section
  const sections: IRSection[] = documents.map((doc) => ({
    type: 'section' as const,
    id: doc.id,
    title: doc.title,
    level: 1,
    content: [],
    children: doc.children,
    source: doc.source,
    wordCount: doc.wordCount,
  }));

  return {
    type: 'document',
    id: 'root',
    title: 'Documentation',
    metadata: {
      generatedFrom: rootPath,
      documentCount: documents.length,
    },
    children: sections,
    source: { path: rootPath, line: 1 },
    wordCount: totalWordCount,
  };
}
