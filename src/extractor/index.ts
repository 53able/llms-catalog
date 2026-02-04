/**
 * Extractor Module
 *
 * Main extraction pipeline: parse → transform → build sections → validate → return IRDocument
 *
 * Exports parser and transformation utilities for Markdown extraction.
 */

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parseMarkdown, type ParseError } from './parser.js';
import { buildSectionTree } from './section-builder.js';
import { IRDocumentSchema } from '../ir/schema.js';
import type { IRDocument } from '../ir/types.js';
import type { Result } from '../types/result.js';
import { ok, err } from '../types/result.js';

// =============================================================================
// Types
// =============================================================================

/** Error during extraction (parsing or validation) */
export interface ExtractionError extends ParseError {
  /** Error type for categorization */
  type: 'parse' | 'validation';
}

// =============================================================================
// Main Extraction Pipeline
// =============================================================================

/**
 * Extract an IR document from Markdown content
 *
 * Pipeline:
 * 1. Parse markdown to mdast AST (with frontmatter)
 * 2. Build section tree from AST
 * 3. Validate IR against Zod schema
 * 4. Return typed IRDocument
 *
 * @param content - Markdown content to extract
 * @param filePath - Source file path (for error reporting and ID generation)
 * @param internalDomains - Optional domains to classify as internal links
 * @returns Result containing validated IRDocument or ExtractionError
 *
 * @example
 * ```typescript
 * const result = extractDocument(markdownContent, 'docs/getting-started.md');
 * if (result.success) {
 *   console.log(result.data.title);
 *   console.log(result.data.children.length); // sections
 * }
 * ```
 */
export function extractDocument(
  content: string,
  filePath: string,
  internalDomains: string[] = []
): Result<IRDocument, ExtractionError> {
  // Step 1: Parse markdown to AST
  const parseResult = parseMarkdown(content, filePath);
  if (!parseResult.success) {
    return err({
      ...parseResult.error,
      type: 'parse',
    });
  }

  const { ast, frontmatter } = parseResult.data;

  // Step 2: Build section tree
  const document = buildSectionTree(ast, frontmatter, filePath, internalDomains);

  // Step 3: Validate with Zod schema
  const validationResult = IRDocumentSchema.safeParse(document);
  if (!validationResult.success) {
    const issues = validationResult.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');

    return err({
      type: 'validation',
      message: `IR validation failed: ${issues}`,
      path: filePath,
    });
  }

  return ok(validationResult.data as IRDocument);
}

/**
 * Extract IR documents from multiple Markdown files with fault isolation
 *
 * Each file is processed independently. Failures are collected but don't
 * stop processing of other files.
 *
 * @param files - Array of { content, path } objects
 * @returns Object containing successful extractions and errors
 */
export function extractDocuments(
  files: Array<{ content: string; path: string }>
): {
  results: IRDocument[];
  errors: ExtractionError[];
} {
  const results: IRDocument[] = [];
  const errors: ExtractionError[] = [];

  for (const file of files) {
    const result = extractDocument(file.content, file.path);

    if (result.success) {
      results.push(result.data);
    } else {
      errors.push(result.error);
    }
  }

  return { results, errors };
}

// =============================================================================
// IR Persistence
// =============================================================================

/** Options for persisting IR to disk */
export interface PersistOptions {
  /** Pretty print JSON (default: true in development, false otherwise) */
  prettyPrint?: boolean;
}

/**
 * Persist an IR document to a JSON file
 *
 * @param document - The IR document to persist
 * @param outputPath - Path to write the JSON file
 * @param options - Persistence options
 * @returns Result with the output path or error
 *
 * @example
 * ```typescript
 * const result = await persistIR(document, '.cache/react/ir.json');
 * if (result.success) {
 *   console.log('Saved to:', result.data);
 * }
 * ```
 */
export async function persistIR(
  document: IRDocument,
  outputPath: string,
  options: PersistOptions = {}
): Promise<Result<string, { message: string }>> {
  const { prettyPrint = process.env.NODE_ENV !== 'production' } = options;

  try {
    // Ensure directory exists
    const dir = dirname(outputPath);
    await mkdir(dir, { recursive: true });

    // Serialize to JSON
    const json = prettyPrint
      ? JSON.stringify(document, null, 2)
      : JSON.stringify(document);

    // Write to file
    await writeFile(outputPath, json, 'utf-8');

    return ok(outputPath);
  } catch (error) {
    return err({
      message: `Failed to persist IR: ${(error as Error).message}`,
    });
  }
}

// =============================================================================
// Re-exports
// =============================================================================

// Parser
export {
  parseMarkdown,
  parseMarkdownFiles,
  type Frontmatter,
  type ParsedMarkdown,
  type ParseError,
} from './parser.js';

// Transformer
export {
  transformNode,
  transformChildren,
  slugify,
  countWords,
  isInternalLink,
  extractText,
} from './transformer.js';

// Section Builder
export { buildSectionTree } from './section-builder.js';

// Discovery
export {
  discoverMarkdownFiles,
  generateSlug,
  toKebabCase,
  getDiscoveryStats,
  type DiscoveredFile,
  type DiscoveryOptions,
} from './discovery.js';

// Tree Builder
export {
  buildDocumentTree,
  normalizeInternalLink,
  resolveDocumentLinks,
  ThresholdExceededError,
  type FileResult,
  type BuildStats,
  type BuildOptions,
  type BuildResult,
} from './tree-builder.js';
