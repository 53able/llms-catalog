/**
 * IR (Intermediate Representation) Types for Markdown Extraction
 *
 * 10 node types as specified in Phase 2 CONTEXT.md:
 * document, section, paragraph, codeBlock, link, list, listItem, table, blockquote, inlineCode
 */

// =============================================================================
// Source Location
// =============================================================================

/** Location in the source file for traceability */
export interface SourceLocation {
  /** Relative path to the source file */
  path: string;
  /** Line number (1-based) */
  line: number;
}

// =============================================================================
// Node Type Enumeration
// =============================================================================

export type IRNodeType =
  | 'document'
  | 'section'
  | 'paragraph'
  | 'codeBlock'
  | 'link'
  | 'list'
  | 'listItem'
  | 'table'
  | 'blockquote'
  | 'inlineCode';

// =============================================================================
// Base Node
// =============================================================================

/** Base interface for all IR nodes */
export interface IRNodeBase {
  /** Node type discriminator */
  type: IRNodeType;
  /** Source location for traceability */
  source: SourceLocation;
  /** Word count for token estimation */
  wordCount: number;
}

// =============================================================================
// Document Node
// =============================================================================

/** Frontmatter metadata extracted from YAML */
export interface DocumentMetadata {
  /** Document title from frontmatter */
  title?: string;
  /** Document description */
  description?: string;
  /** Sidebar label for navigation */
  sidebar_label?: string;
  /** Additional frontmatter fields */
  [key: string]: unknown;
}

/** Root node representing an entire Markdown document */
export interface IRDocument extends IRNodeBase {
  type: 'document';
  /** Unique document ID (derived from path) */
  id: string;
  /** Document title (from frontmatter or first heading) */
  title: string;
  /** Frontmatter metadata */
  metadata: DocumentMetadata;
  /** Top-level sections */
  children: IRSection[];
}

// =============================================================================
// Section Node
// =============================================================================

/** Section node representing a heading-delimited section */
export interface IRSection extends IRNodeBase {
  type: 'section';
  /** Section ID (slug from heading) */
  id: string;
  /** Section title (heading text) */
  title: string;
  /** Heading level (1-6) */
  level: number;
  /** Section content (paragraphs, code blocks, etc.) */
  content: IRContentNode[];
  /** Nested subsections */
  children: IRSection[];
}

// =============================================================================
// Content Nodes
// =============================================================================

/** Paragraph node containing text content */
export interface IRParagraph extends IRNodeBase {
  type: 'paragraph';
  /** Plain text content */
  text: string;
  /** Inline elements (links, inline code) */
  inlines: IRInlineNode[];
}

/** Code block node */
export interface IRCodeBlock extends IRNodeBase {
  type: 'codeBlock';
  /** Programming language identifier */
  language: string | null;
  /** Code content */
  code: string;
  /** Optional filename or title */
  meta: string | null;
}

/** Link node (internal or external) */
export interface IRLink extends IRNodeBase {
  type: 'link';
  /** Link text */
  text: string;
  /** URL (normalized for internal links) */
  url: string;
  /** Whether this is an internal documentation link */
  isInternal: boolean;
}

/** List node (ordered or unordered) */
export interface IRList extends IRNodeBase {
  type: 'list';
  /** Whether the list is ordered (numbered) */
  ordered: boolean;
  /** Starting number for ordered lists */
  start: number | null;
  /** List items */
  items: IRListItem[];
}

/** List item node */
export interface IRListItem extends IRNodeBase {
  type: 'listItem';
  /** Item content */
  content: IRContentNode[];
  /** Whether the item is checked (for task lists) */
  checked: boolean | null;
}

/** Table node */
export interface IRTable extends IRNodeBase {
  type: 'table';
  /** Table headers */
  headers: string[];
  /** Column alignments */
  alignments: Array<'left' | 'center' | 'right' | null>;
  /** Table rows (each row is an array of cell contents) */
  rows: string[][];
}

/** Blockquote node */
export interface IRBlockquote extends IRNodeBase {
  type: 'blockquote';
  /** Quoted content */
  content: IRContentNode[];
}

/** Inline code node */
export interface IRInlineCode extends IRNodeBase {
  type: 'inlineCode';
  /** Code content */
  code: string;
}

// =============================================================================
// Node Unions
// =============================================================================

/** Inline nodes that can appear within paragraphs */
export type IRInlineNode = IRLink | IRInlineCode;

/** Content nodes that can appear within sections */
export type IRContentNode =
  | IRParagraph
  | IRCodeBlock
  | IRList
  | IRTable
  | IRBlockquote;

/** All IR node types */
export type IRNode =
  | IRDocument
  | IRSection
  | IRParagraph
  | IRCodeBlock
  | IRLink
  | IRList
  | IRListItem
  | IRTable
  | IRBlockquote
  | IRInlineCode;
