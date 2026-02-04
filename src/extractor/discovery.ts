/**
 * File Discovery Module
 *
 * Discovers Markdown files in a documentation directory with proper ordering.
 * - index.md files are processed first in each directory
 * - Files are sorted alphabetically within each directory
 * - Generates URL-friendly slugs from file paths
 */

import { readdir, stat } from 'node:fs/promises';
import { join, relative, dirname, basename, extname, sep } from 'node:path';

// =============================================================================
// Types
// =============================================================================

/** Discovered Markdown file with metadata */
export interface DiscoveredFile {
  /** Absolute path to the file */
  absolutePath: string;
  /** Relative path from the docs root */
  relativePath: string;
  /** URL-friendly slug derived from path */
  slug: string;
  /** Directory depth (0 for root level) */
  depth: number;
}

/** Options for file discovery */
export interface DiscoveryOptions {
  /** Directories to exclude (default: node_modules, .git, .cache) */
  excludeDirs?: string[];
  /** File name patterns to exclude (default: files starting with _) */
  excludePatterns?: RegExp[];
}

// =============================================================================
// Constants
// =============================================================================

/** Default directories to exclude from discovery */
const DEFAULT_EXCLUDE_DIRS = [
  'node_modules',
  '.git',
  '.cache',
  '.github',
  '.vscode',
  '__tests__',
  '__mocks__',
  'coverage',
  'dist',
  'build',
];

/** Default file patterns to exclude (drafts, hidden files) */
const DEFAULT_EXCLUDE_PATTERNS = [
  /^_/, // Files starting with underscore (drafts)
  /^\./, // Hidden files
];

// =============================================================================
// Slug Generation
// =============================================================================

/**
 * Convert a path segment to kebab-case slug
 *
 * Handles:
 * - camelCase → kebab-case
 * - PascalCase → kebab-case
 * - SCREAMING_SNAKE_CASE → screaming-snake-case
 * - spaces → hyphens
 * - special characters removed
 *
 * @example
 * toKebabCase('useState') // 'use-state'
 * toKebabCase('MyComponent') // 'my-component'
 * toKebabCase('CONTRIBUTING') // 'contributing'
 */
export function toKebabCase(str: string): string {
  return (
    str
      // Insert hyphen before uppercase letters (for camelCase/PascalCase)
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      // Insert hyphen between consecutive uppercase and lowercase (for acronyms)
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
      // Replace underscores and spaces with hyphens
      .replace(/[_\s]+/g, '-')
      // Remove special characters except hyphens
      .replace(/[^\w-]/g, '')
      // Convert to lowercase
      .toLowerCase()
      // Collapse multiple hyphens
      .replace(/-+/g, '-')
      // Remove leading/trailing hyphens
      .replace(/^-|-$/g, '')
  );
}

/**
 * Generate a URL-friendly slug from a relative file path
 *
 * Rules:
 * - Remove .md extension
 * - index.md becomes the directory slug (or / for root)
 * - Convert path segments to kebab-case
 * - Join with /
 *
 * @example
 * generateSlug('index.md') // ''
 * generateSlug('getting-started/index.md') // 'getting-started'
 * generateSlug('hooks/useState.md') // 'hooks/use-state'
 */
export function generateSlug(relativePath: string): string {
  // Normalize path separators
  const normalizedPath = relativePath.replace(/\\/g, '/');

  // Remove .md extension
  const withoutExt = normalizedPath.replace(/\.md$/i, '');

  // Split into segments
  const segments = withoutExt.split('/').filter(Boolean);

  // Handle index files - remove the 'index' segment
  if (segments.length > 0 && segments[segments.length - 1].toLowerCase() === 'index') {
    segments.pop();
  }

  // Convert each segment to kebab-case
  const kebabSegments = segments.map(toKebabCase);

  // Join and return
  return kebabSegments.join('/');
}

// =============================================================================
// File Discovery
// =============================================================================

/**
 * Check if a file should be excluded based on patterns
 */
function shouldExcludeFile(
  fileName: string,
  excludePatterns: RegExp[]
): boolean {
  return excludePatterns.some((pattern) => pattern.test(fileName));
}

/**
 * Check if a directory should be excluded
 */
function shouldExcludeDir(dirName: string, excludeDirs: string[]): boolean {
  return excludeDirs.includes(dirName);
}

/**
 * Sort files with index.md first, then alphabetically
 */
function sortFilesWithIndexFirst(files: string[]): string[] {
  return [...files].sort((a, b) => {
    const aIsIndex = basename(a).toLowerCase() === 'index.md';
    const bIsIndex = basename(b).toLowerCase() === 'index.md';

    // Index files come first
    if (aIsIndex && !bIsIndex) return -1;
    if (!aIsIndex && bIsIndex) return 1;

    // Otherwise sort alphabetically (case-insensitive)
    return a.toLowerCase().localeCompare(b.toLowerCase());
  });
}

/**
 * Recursively discover Markdown files in a directory
 *
 * @param rootPath - Root directory to search from
 * @param options - Discovery options
 * @returns Array of discovered files with metadata
 *
 * @example
 * ```typescript
 * const files = await discoverMarkdownFiles('.cache/react/');
 * for (const file of files) {
 *   console.log(`${file.slug}: ${file.relativePath}`);
 * }
 * ```
 */
export async function discoverMarkdownFiles(
  rootPath: string,
  options: DiscoveryOptions = {}
): Promise<DiscoveredFile[]> {
  const excludeDirs = options.excludeDirs ?? DEFAULT_EXCLUDE_DIRS;
  const excludePatterns = options.excludePatterns ?? DEFAULT_EXCLUDE_PATTERNS;

  const discovered: DiscoveredFile[] = [];

  /**
   * Recursive directory walker
   */
  async function walk(currentPath: string, depth: number): Promise<void> {
    let entries: string[];

    try {
      entries = await readdir(currentPath);
    } catch {
      // Directory not readable, skip
      return;
    }

    // Separate files and directories
    const files: string[] = [];
    const directories: string[] = [];

    for (const entry of entries) {
      const entryPath = join(currentPath, entry);

      try {
        const stats = await stat(entryPath);

        if (stats.isDirectory()) {
          // Check directory exclusion
          if (!shouldExcludeDir(entry, excludeDirs)) {
            directories.push(entryPath);
          }
        } else if (stats.isFile()) {
          // Check if it's a markdown file
          if (extname(entry).toLowerCase() === '.md') {
            // Check file exclusion
            if (!shouldExcludeFile(entry, excludePatterns)) {
              files.push(entryPath);
            }
          }
        }
      } catch {
        // Can't stat entry, skip
        continue;
      }
    }

    // Sort files with index.md first
    const sortedFiles = sortFilesWithIndexFirst(files);

    // Add files to discovered list
    for (const filePath of sortedFiles) {
      const relativePath = relative(rootPath, filePath);
      const slug = generateSlug(relativePath);

      discovered.push({
        absolutePath: filePath,
        relativePath,
        slug,
        depth,
      });
    }

    // Sort and recurse into directories
    const sortedDirs = [...directories].sort((a, b) =>
      a.toLowerCase().localeCompare(b.toLowerCase())
    );

    for (const dir of sortedDirs) {
      await walk(dir, depth + 1);
    }
  }

  // Start walking from root
  await walk(rootPath, 0);

  return discovered;
}

/**
 * Get discovery statistics
 */
export function getDiscoveryStats(files: DiscoveredFile[]): {
  total: number;
  byDepth: Map<number, number>;
  indexFiles: number;
} {
  const byDepth = new Map<number, number>();
  let indexFiles = 0;

  for (const file of files) {
    // Count by depth
    byDepth.set(file.depth, (byDepth.get(file.depth) ?? 0) + 1);

    // Count index files
    if (basename(file.relativePath).toLowerCase() === 'index.md') {
      indexFiles++;
    }
  }

  return {
    total: files.length,
    byDepth,
    indexFiles,
  };
}
