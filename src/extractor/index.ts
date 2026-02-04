/**
 * Extractor Module
 *
 * Exports parser and transformation utilities for Markdown extraction.
 */

export {
  parseMarkdown,
  parseMarkdownFiles,
  type Frontmatter,
  type ParsedMarkdown,
  type ParseError,
} from './parser.js';
