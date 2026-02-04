/**
 * AST to IR Node Transformers
 *
 * Transforms mdast AST nodes to IR (Intermediate Representation) nodes.
 * Each mdast node type has a corresponding transformer that produces
 * properly typed IR nodes with source locations and word counts.
 */

import type { Node, Parent, RootContent } from 'mdast';
import type {
  SourceLocation,
  IRParagraph,
  IRCodeBlock,
  IRLink,
  IRList,
  IRListItem,
  IRTable,
  IRBlockquote,
  IRInlineCode,
  IRContentNode,
  IRInlineNode,
} from '../ir/types.js';

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Slugify a string for use as an ID
 * Converts "Hello World!" to "hello-world"
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '') // Remove special characters
    .replace(/\s+/g, '-') // Replace spaces with hyphens
    .replace(/-+/g, '-') // Replace multiple hyphens with single
    .replace(/^-|-$/g, ''); // Remove leading/trailing hyphens
}

/**
 * Count words in a string
 * Used for token estimation
 */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Check if a URL is an internal documentation link
 * Internal links are relative paths, start with /, or match configured internal domains
 */
export function isInternalLink(url: string, internalDomains: string[] = []): boolean {
  // Check if URL matches configured internal domains
  if (/^(https?:)?\/\//.test(url) && internalDomains.length > 0) {
    try {
      const urlObj = new URL(url, 'https://placeholder.com');
      if (internalDomains.some(domain => urlObj.hostname === domain || urlObj.hostname.endsWith('.' + domain))) {
        return true;
      }
    } catch {
      // Invalid URL, continue with default logic
    }
  }
  // External links start with http://, https://, or //
  if (/^(https?:)?\/\//.test(url)) {
    return false;
  }
  // mailto:, tel:, etc.
  if (/^[a-z]+:/i.test(url)) {
    return false;
  }
  // Everything else is internal
  return true;
}

/**
 * Extract plain text from an mdast node recursively
 * Handles nested structures like emphasis, strong, links, etc.
 */
export function extractText(node: Node): string {
  // Text node
  if (node.type === 'text') {
    return (node as { type: 'text'; value: string }).value;
  }

  // Inline code
  if (node.type === 'inlineCode') {
    return (node as { type: 'inlineCode'; value: string }).value;
  }

  // Code block
  if (node.type === 'code') {
    return (node as { type: 'code'; value: string }).value;
  }

  // Nodes with children - recursively extract
  if ('children' in node && Array.isArray((node as Parent).children)) {
    return (node as Parent).children.map(extractText).join('');
  }

  return '';
}

/**
 * Get source location from an mdast node
 */
export function getSourceLocation(node: Node, filePath: string): SourceLocation {
  return {
    path: filePath,
    line: node.position?.start.line ?? 1,
  };
}

// =============================================================================
// Inline Node Transformers
// =============================================================================

/**
 * Transform mdast inlineCode to IR inlineCode
 */
export function transformInlineCode(
  node: { type: 'inlineCode'; value: string; position?: Node['position'] },
  filePath: string
): IRInlineCode {
  return {
    type: 'inlineCode',
    code: node.value,
    source: getSourceLocation(node as Node, filePath),
    wordCount: countWords(node.value),
  };
}

/**
 * Transform mdast link to IR link
 */
export function transformLink(
  node: {
    type: 'link';
    url: string;
    children: Node[];
    position?: Node['position'];
  },
  filePath: string,
  internalDomains: string[] = []
): IRLink {
  const text = node.children.map(extractText).join('');
  return {
    type: 'link',
    text,
    url: node.url,
    isInternal: isInternalLink(node.url, internalDomains),
    source: getSourceLocation(node as Node, filePath),
    wordCount: countWords(text),
  };
}

/**
 * Extract inline nodes (links, inline code) from paragraph children
 */
export function extractInlines(
  children: Node[],
  filePath: string,
  internalDomains: string[] = []
): IRInlineNode[] {
  const inlines: IRInlineNode[] = [];

  for (const child of children) {
    if (child.type === 'inlineCode') {
      inlines.push(
        transformInlineCode(
          child as { type: 'inlineCode'; value: string; position?: Node['position'] },
          filePath
        )
      );
    } else if (child.type === 'link') {
      inlines.push(
        transformLink(
          child as {
            type: 'link';
            url: string;
            children: Node[];
            position?: Node['position'];
          },
          filePath,
          internalDomains
        )
      );
    } else if ('children' in child && Array.isArray((child as Parent).children)) {
      // Recursively search in nested nodes (emphasis, strong, etc.)
      inlines.push(...extractInlines((child as Parent).children, filePath, internalDomains));
    }
  }

  return inlines;
}

// =============================================================================
// Content Node Transformers
// =============================================================================

/**
 * Transform mdast paragraph to IR paragraph
 */
export function transformParagraph(
  node: { type: 'paragraph'; children: Node[]; position?: Node['position'] },
  filePath: string,
  internalDomains: string[] = []
): IRParagraph {
  const text = node.children.map(extractText).join('');
  const inlines = extractInlines(node.children, filePath, internalDomains);

  return {
    type: 'paragraph',
    text,
    inlines,
    source: getSourceLocation(node as Node, filePath),
    wordCount: countWords(text),
  };
}

/**
 * Transform mdast code block to IR codeBlock
 */
export function transformCodeBlock(
  node: {
    type: 'code';
    value: string;
    lang?: string | null;
    meta?: string | null;
    position?: Node['position'];
  },
  filePath: string
): IRCodeBlock {
  return {
    type: 'codeBlock',
    code: node.value,
    language: node.lang ?? null,
    meta: node.meta ?? null,
    source: getSourceLocation(node as Node, filePath),
    wordCount: countWords(node.value),
  };
}

/**
 * Transform mdast table to IR table
 */
export function transformTable(
  node: {
    type: 'table';
    align?: Array<'left' | 'center' | 'right' | null> | null;
    children: Array<{
      type: 'tableRow';
      children: Array<{ type: 'tableCell'; children: Node[] }>;
    }>;
    position?: Node['position'];
  },
  filePath: string
): IRTable {
  const [headerRow, ...dataRows] = node.children;

  const headers = headerRow?.children.map((cell) =>
    cell.children.map(extractText).join('')
  ) ?? [];

  const rows = dataRows.map((row) =>
    row.children.map((cell) => cell.children.map(extractText).join(''))
  );

  const alignments = node.align ?? headers.map(() => null);

  // Calculate word count from all cells
  const allCells = [headers, ...rows].flat();
  const totalWordCount = allCells.reduce((sum, cell) => sum + countWords(cell), 0);

  return {
    type: 'table',
    headers,
    alignments,
    rows,
    source: getSourceLocation(node as Node, filePath),
    wordCount: totalWordCount,
  };
}

/**
 * Transform mdast blockquote to IR blockquote
 */
export function transformBlockquote(
  node: { type: 'blockquote'; children: Node[]; position?: Node['position'] },
  filePath: string,
  internalDomains: string[] = []
): IRBlockquote {
  const content = transformChildren(node.children, filePath, internalDomains);
  const totalWordCount = content.reduce((sum, n) => sum + n.wordCount, 0);

  return {
    type: 'blockquote',
    content,
    source: getSourceLocation(node as Node, filePath),
    wordCount: totalWordCount,
  };
}

/**
 * Transform mdast listItem to IR listItem
 */
export function transformListItem(
  node: {
    type: 'listItem';
    children: Node[];
    checked?: boolean | null;
    position?: Node['position'];
  },
  filePath: string,
  internalDomains: string[] = []
): IRListItem {
  const content = transformChildren(node.children, filePath, internalDomains);
  const totalWordCount = content.reduce((sum, n) => sum + n.wordCount, 0);

  return {
    type: 'listItem',
    content,
    checked: node.checked ?? null,
    source: getSourceLocation(node as Node, filePath),
    wordCount: totalWordCount,
  };
}

/**
 * Transform mdast list to IR list
 */
export function transformList(
  node: {
    type: 'list';
    ordered?: boolean | null;
    start?: number | null;
    children: Array<{
      type: 'listItem';
      children: Node[];
      checked?: boolean | null;
      position?: Node['position'];
    }>;
    position?: Node['position'];
  },
  filePath: string,
  internalDomains: string[] = []
): IRList {
  const items = node.children.map((item) => transformListItem(item, filePath, internalDomains));
  const totalWordCount = items.reduce((sum, item) => sum + item.wordCount, 0);

  return {
    type: 'list',
    ordered: node.ordered ?? false,
    start: node.ordered ? (node.start ?? 1) : null,
    items,
    source: getSourceLocation(node as Node, filePath),
    wordCount: totalWordCount,
  };
}

// =============================================================================
// Generic Node Transformer
// =============================================================================

/**
 * Transform a single mdast node to IR content node
 * Returns null for ignored node types (html, image, etc.)
 */
export function transformNode(
  node: RootContent,
  filePath: string,
  internalDomains: string[] = []
): IRContentNode | null {
  switch (node.type) {
    case 'paragraph':
      return transformParagraph(
        node as { type: 'paragraph'; children: Node[]; position?: Node['position'] },
        filePath,
        internalDomains
      );

    case 'code':
      return transformCodeBlock(
        node as {
          type: 'code';
          value: string;
          lang?: string | null;
          meta?: string | null;
          position?: Node['position'];
        },
        filePath
      );

    case 'table':
      return transformTable(
        node as {
          type: 'table';
          align?: Array<'left' | 'center' | 'right' | null> | null;
          children: Array<{
            type: 'tableRow';
            children: Array<{ type: 'tableCell'; children: Node[] }>;
          }>;
          position?: Node['position'];
        },
        filePath
      );

    case 'blockquote':
      return transformBlockquote(
        node as { type: 'blockquote'; children: Node[]; position?: Node['position'] },
        filePath,
        internalDomains
      );

    case 'list':
      return transformList(
        node as {
          type: 'list';
          ordered?: boolean | null;
          start?: number | null;
          children: Array<{
            type: 'listItem';
            children: Node[];
            checked?: boolean | null;
            position?: Node['position'];
          }>;
          position?: Node['position'];
        },
        filePath,
        internalDomains
      );

    // Ignored types: html, image, comment, yaml (frontmatter), heading (handled by section builder)
    case 'html':
    case 'image':
    case 'yaml':
    case 'heading':
    case 'thematicBreak':
    case 'definition':
    case 'footnoteDefinition':
      return null;

    default:
      // Unknown node types are ignored
      return null;
  }
}

/**
 * Transform an array of mdast children to IR content nodes
 * Filters out null results (ignored node types)
 */
export function transformChildren(
  children: Node[],
  filePath: string,
  internalDomains: string[] = []
): IRContentNode[] {
  return children
    .map((child) => transformNode(child as RootContent, filePath, internalDomains))
    .filter((node): node is IRContentNode => node !== null);
}
