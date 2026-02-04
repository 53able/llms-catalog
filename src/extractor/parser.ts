/**
 * Markdown Parser Pipeline
 *
 * Converts Markdown files to mdast AST using unified/remark with:
 * - GitHub Flavored Markdown (tables, strikethrough, etc.)
 * - YAML frontmatter extraction
 * - Result pattern for error handling
 */

import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkFrontmatter from 'remark-frontmatter';
import { parse as parseYaml } from 'yaml';
import type { Root, Yaml } from 'mdast';
import type { Result } from '../types/result.js';
import { ok, err } from '../types/result.js';

// =============================================================================
// Types
// =============================================================================

/** Parsed frontmatter metadata */
export interface Frontmatter {
  title?: string;
  description?: string;
  sidebar_label?: string;
  [key: string]: unknown;
}

/** Result of parsing a Markdown file */
export interface ParsedMarkdown {
  /** mdast AST root node */
  ast: Root;
  /** Extracted frontmatter (empty object if none) */
  frontmatter: Frontmatter;
  /** Source file path */
  path: string;
}

/** Error during parsing */
export interface ParseError {
  /** Error message */
  message: string;
  /** Source file path */
  path: string;
  /** Line number (if available) */
  line?: number;
}

// =============================================================================
// Parser Pipeline
// =============================================================================

/**
 * Create the unified processor pipeline
 *
 * Pipeline:
 * 1. remarkParse - Markdown to mdast
 * 2. remarkGfm - GitHub Flavored Markdown extensions
 * 3. remarkFrontmatter - YAML frontmatter support
 */
const createProcessor = () =>
  unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkFrontmatter, ['yaml']);

// =============================================================================
// Frontmatter Extraction
// =============================================================================

/**
 * Extract frontmatter from the AST
 *
 * Looks for a YAML node at the start of the document and parses it.
 * Returns empty object if no frontmatter is present.
 */
function extractFrontmatter(ast: Root, filePath: string): Result<Frontmatter, ParseError> {
  // Find YAML node (typically first child if present)
  const yamlNode = ast.children.find((node): node is Yaml => node.type === 'yaml');

  if (!yamlNode) {
    return ok({});
  }

  try {
    const parsed = parseYaml(yamlNode.value);

    // Ensure parsed result is an object
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return ok({});
    }

    return ok(parsed as Frontmatter);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown YAML parse error';
    return err({
      message: `Failed to parse frontmatter: ${message}`,
      path: filePath,
      line: yamlNode.position?.start.line,
    });
  }
}

// =============================================================================
// Public API
// =============================================================================

/**
 * Parse a Markdown string into an mdast AST with frontmatter extraction
 *
 * @param content - Markdown content to parse
 * @param filePath - Source file path (for error reporting)
 * @returns Result containing ParsedMarkdown or ParseError
 *
 * @example
 * ```typescript
 * const result = parseMarkdown(content, 'docs/getting-started.md');
 * if (result.success) {
 *   console.log(result.data.frontmatter.title);
 *   console.log(result.data.ast.children.length);
 * }
 * ```
 */
export function parseMarkdown(
  content: string,
  filePath: string
): Result<ParsedMarkdown, ParseError> {
  try {
    const processor = createProcessor();
    const ast = processor.parse(content);

    // Extract frontmatter
    const frontmatterResult = extractFrontmatter(ast, filePath);

    if (!frontmatterResult.success) {
      return frontmatterResult;
    }

    return ok({
      ast,
      frontmatter: frontmatterResult.data,
      path: filePath,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown parse error';
    return err({
      message: `Failed to parse Markdown: ${message}`,
      path: filePath,
    });
  }
}

/**
 * Parse multiple Markdown files with fault isolation
 *
 * Each file is parsed independently. Failures are collected but don't
 * stop processing of other files.
 *
 * @param files - Array of { content, path } objects
 * @returns Object containing successful parses and errors
 */
export function parseMarkdownFiles(
  files: Array<{ content: string; path: string }>
): {
  results: ParsedMarkdown[];
  errors: ParseError[];
} {
  const results: ParsedMarkdown[] = [];
  const errors: ParseError[] = [];

  for (const file of files) {
    const result = parseMarkdown(file.content, file.path);

    if (result.success) {
      results.push(result.data);
    } else {
      errors.push(result.error);
    }
  }

  return { results, errors };
}
