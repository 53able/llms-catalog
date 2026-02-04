/**
 * Section Hierarchy Builder
 *
 * Builds nested section structure from mdast AST based on heading levels.
 * Transforms flat AST with headings into hierarchical IR sections.
 *
 * Hierarchy Rules:
 * - h1 is always top-level section
 * - h2 becomes child of most recent h1
 * - h3 becomes child of most recent h2
 * - etc.
 *
 * Edge Cases:
 * - Document without headings → content goes in root document
 * - Heading level jumps (h1 → h3) → treat h3 as child of most recent section
 * - Multiple h1s → siblings at top level
 */

import type { Root, RootContent, Heading } from 'mdast';
import type {
  IRDocument,
  IRSection,
  IRContentNode,
  DocumentMetadata,
} from '../ir/types.js';
import {
  slugify,
  extractText,
  transformNode,
  getSourceLocation,
  countWords,
} from './transformer.js';
import type { Frontmatter } from './parser.js';

// =============================================================================
// Types
// =============================================================================

/** Internal structure for tracking section building state */
interface SectionStack {
  /** Section at this level */
  section: IRSection;
  /** Heading level (1-6) */
  level: number;
}

// =============================================================================
// Section Building
// =============================================================================

/**
 * Create an IR section from an mdast heading
 */
function createSection(
  heading: Heading,
  filePath: string
): IRSection {
  const title = extractText(heading);
  return {
    type: 'section',
    id: slugify(title) || 'section',
    title,
    level: heading.depth,
    content: [],
    children: [],
    source: getSourceLocation(heading, filePath),
    wordCount: 0, // Will be calculated when content is added
  };
}

/**
 * Add content to a section and update word count
 */
function addContentToSection(section: IRSection, content: IRContentNode): void {
  section.content.push(content);
  section.wordCount += content.wordCount;
}

/**
 * Add child section and update parent's word count
 */
function addChildSection(parent: IRSection, child: IRSection): void {
  parent.children.push(child);
  // Child's word count includes its title
  parent.wordCount += child.wordCount + countWords(child.title);
}

/**
 * Find the appropriate parent for a section based on heading level
 *
 * Walk up the stack to find a section with a lower level (higher in hierarchy).
 * Returns the stack index where the new section should be inserted.
 */
function findParentIndex(stack: SectionStack[], level: number): number {
  // Walk up from the end to find a section with lower level
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i].level < level) {
      return i;
    }
  }
  // No parent found (this is a top-level section)
  return -1;
}

/**
 * Build section tree from mdast AST
 *
 * Processes AST nodes sequentially:
 * 1. Headings create new sections at appropriate nesting level
 * 2. Content nodes are added to the current section
 * 3. Non-heading nodes before first heading go to document root
 *
 * @param ast - mdast AST root node
 * @param frontmatter - Extracted frontmatter metadata
 * @param filePath - Source file path for traceability
 * @param internalDomains - Optional domains to classify as internal links
 * @returns IR document with hierarchical sections
 */
export function buildSectionTree(
  ast: Root,
  frontmatter: Frontmatter,
  filePath: string,
  internalDomains: string[] = []
): IRDocument {
  // Top-level sections
  const rootSections: IRSection[] = [];

  // Stack tracks current position in section hierarchy
  const stack: SectionStack[] = [];

  // Content before first heading (goes directly into document)
  const preambleContent: IRContentNode[] = [];

  // Track if we've seen any headings
  let hasSeenHeading = false;

  // Process each child node
  for (const node of ast.children) {
    if (node.type === 'heading') {
      hasSeenHeading = true;
      const heading = node as Heading;
      const section = createSection(heading, filePath);

      // Find where to insert this section
      const parentIndex = findParentIndex(stack, heading.depth);

      if (parentIndex === -1) {
        // Top-level section
        rootSections.push(section);
        // Clear stack and start new
        stack.length = 0;
        stack.push({ section, level: heading.depth });
      } else {
        // Child of an existing section
        const parent = stack[parentIndex].section;
        addChildSection(parent, section);
        // Trim stack to parent and add new section
        stack.length = parentIndex + 1;
        stack.push({ section, level: heading.depth });
      }
    } else {
      // Content node
      const transformed = transformNode(node as RootContent, filePath, internalDomains);
      if (transformed) {
        if (!hasSeenHeading) {
          // Content before first heading
          preambleContent.push(transformed);
        } else if (stack.length > 0) {
          // Add to current section (last on stack)
          const current = stack[stack.length - 1].section;
          addContentToSection(current, transformed);
        }
      }
    }
  }

  // Determine document title:
  // 1. From frontmatter.title
  // 2. From first h1 heading
  // 3. From file path
  const title =
    frontmatter.title ??
    rootSections.find((s) => s.level === 1)?.title ??
    deriveTitle(filePath);

  // Calculate document word count
  const preambleWordCount = preambleContent.reduce((sum, n) => sum + n.wordCount, 0);
  const sectionsWordCount = rootSections.reduce(
    (sum, s) => sum + s.wordCount + countWords(s.title),
    0
  );

  // Build document metadata
  const metadata: DocumentMetadata = {
    ...frontmatter,
  };

  // Create document
  const document: IRDocument = {
    type: 'document',
    id: deriveDocumentId(filePath),
    title,
    metadata,
    children: rootSections,
    source: {
      path: filePath,
      line: 1,
    },
    wordCount: preambleWordCount + sectionsWordCount,
  };

  // If there's preamble content and no root sections, create an implicit section
  if (preambleContent.length > 0) {
    if (rootSections.length === 0) {
      // Document with no headings - create implicit root section
      const implicitSection: IRSection = {
        type: 'section',
        id: 'content',
        title: title,
        level: 1,
        content: preambleContent,
        children: [],
        source: {
          path: filePath,
          line: 1,
        },
        wordCount: preambleWordCount,
      };
      document.children = [implicitSection];
    } else {
      // Prepend preamble to first section's content
      const firstSection = rootSections[0];
      firstSection.content = [...preambleContent, ...firstSection.content];
      firstSection.wordCount += preambleWordCount;
    }
  }

  return document;
}

// =============================================================================
// Utilities
// =============================================================================

/**
 * Derive document ID from file path
 * "docs/getting-started/installation.md" → "getting-started-installation"
 */
function deriveDocumentId(filePath: string): string {
  return filePath
    .replace(/^.*?docs\//, '') // Remove path prefix up to docs/
    .replace(/\.mdx?$/, '') // Remove .md or .mdx extension
    .replace(/\/index$/, '') // Remove /index suffix
    .replace(/\//g, '-') // Replace slashes with hyphens
    .replace(/^-|-$/g, ''); // Trim leading/trailing hyphens
}

/**
 * Derive title from file path
 * "docs/getting-started/installation.md" → "installation"
 */
function deriveTitle(filePath: string): string {
  const filename = filePath.split('/').pop() ?? filePath;
  return filename
    .replace(/\.mdx?$/, '') // Remove extension
    .replace(/-/g, ' ') // Replace hyphens with spaces
    .replace(/\b\w/g, (c) => c.toUpperCase()); // Title case
}
