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

export {
  transformNode,
  transformChildren,
  slugify,
  countWords,
  isInternalLink,
  extractText,
} from './transformer.js';

export { buildSectionTree } from './section-builder.js';
