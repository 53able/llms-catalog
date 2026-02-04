/**
 * IndexGraph Builder
 *
 * Processes IR documents into a bidirectional graph structure:
 * - Creates document and section nodes
 * - Extracts internal links and builds bidirectional relationships
 * - Derives categories from directory paths
 * - Tracks unresolved links with warnings
 */

import type {
  IRDocument,
  IRSection,
  IRContentNode,
  IRParagraph,
  IRList,
  IRBlockquote,
  IRLink,
} from '../ir/index.js';
import type { GraphNode, IndexGraph, UnresolvedLink } from './types.js';
import { logger } from '../utils/logger.js';

// =============================================================================
// Types
// =============================================================================

/** Result of building an IndexGraph */
export interface BuildGraphResult {
  /** The built IndexGraph */
  graph: IndexGraph;
  /** Statistics about the build process */
  stats: {
    /** Total internal links processed */
    totalInternalLinks: number;
    /** Total external links found */
    totalExternalLinks: number;
    /** Time taken to build in milliseconds */
    buildTimeMs: number;
  };
}

/** Temporary link record during build phase */
interface PendingLink {
  fromNodeId: string;
  toUrl: string;
  text: string;
}

// =============================================================================
// Category Derivation
// =============================================================================

/**
 * Derive category from file path.
 * Examples:
 * - docs/hooks/useState.md → "hooks"
 * - docs/reference/react.md → "reference"
 * - docs/index.md → "root"
 * - CHANGELOG.md → "root"
 */
function deriveCategory(path: string): string {
  // Normalize path separators
  const normalizedPath = path.replace(/\\/g, '/');

  // Remove leading docs/ if present
  const withoutDocs = normalizedPath.replace(/^docs\//, '');

  // Split into segments
  const segments = withoutDocs.split('/').filter(Boolean);

  // If only one segment (file at root), return "root"
  if (segments.length <= 1) {
    return 'root';
  }

  // Return the first directory segment as category
  return segments[0];
}

// =============================================================================
// Node ID Generation
// =============================================================================

/**
 * Generate node ID from path and optional anchor.
 * Normalizes path by removing .md extension and leading slashes.
 */
function generateNodeId(path: string, anchor?: string): string {
  // Normalize path
  let id = path
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\.md$/i, '')
    .replace(/^docs\//, '');

  // Handle index files
  if (id.endsWith('/index') || id === 'index') {
    id = id.replace(/\/?index$/, '') || 'root';
  }

  // Add leading slash
  id = '/' + id;

  // Add anchor if present
  if (anchor) {
    id += '#' + anchor;
  }

  return id;
}

/**
 * Parse a link URL to extract document path and anchor.
 */
function parseInternalLink(url: string): { path: string; anchor?: string } | null {
  // Handle empty or invalid URLs
  if (!url || url.startsWith('http://') || url.startsWith('https://') || url.startsWith('mailto:')) {
    return null;
  }

  // Remove leading ./ or /
  let normalized = url.replace(/^\.\//, '').replace(/^\//, '');

  // Split anchor
  const [pathPart, anchor] = normalized.split('#');

  // Must have a path component
  if (!pathPart) {
    return anchor ? { path: '', anchor } : null;
  }

  return {
    path: pathPart,
    anchor: anchor || undefined,
  };
}

// =============================================================================
// Link Extraction
// =============================================================================

/**
 * Extract all links from an IR content node recursively.
 */
function extractLinksFromContent(content: IRContentNode[]): IRLink[] {
  const links: IRLink[] = [];

  for (const node of content) {
    switch (node.type) {
      case 'paragraph':
        // Extract links from paragraph inlines
        for (const inline of (node as IRParagraph).inlines) {
          if (inline.type === 'link') {
            links.push(inline as IRLink);
          }
        }
        break;

      case 'list':
        // Recurse into list items
        for (const item of (node as IRList).items) {
          links.push(...extractLinksFromContent(item.content));
        }
        break;

      case 'blockquote':
        // Recurse into blockquote content
        links.push(...extractLinksFromContent((node as IRBlockquote).content));
        break;
    }
  }

  return links;
}

/**
 * Extract all links from a section and its children.
 */
function extractLinksFromSection(section: IRSection): IRLink[] {
  const links: IRLink[] = [];

  // Links from section content
  links.push(...extractLinksFromContent(section.content));

  // Links from child sections
  for (const child of section.children) {
    links.push(...extractLinksFromSection(child));
  }

  return links;
}

// =============================================================================
// Graph Builder
// =============================================================================

/**
 * Build an IndexGraph from an IR document tree.
 *
 * @param ir The root IR document containing all parsed documents
 * @returns BuildGraphResult with the graph and build statistics
 */
export function buildIndexGraph(ir: IRDocument): BuildGraphResult {
  const startTime = Date.now();
  const nodes: Record<string, GraphNode> = {};
  const pendingLinks: PendingLink[] = [];
  const unresolvedLinks: UnresolvedLink[] = [];
  let totalInternalLinks = 0;
  let totalExternalLinks = 0;

  // Map from normalized paths to node IDs for link resolution
  const pathToNodeId = new Map<string, string>();

  // ==========================================================================
  // Pass 1: Create all nodes
  // ==========================================================================

  function createNodesFromSection(
    section: IRSection,
    documentPath: string,
    isTopLevel: boolean
  ): void {
    // Determine if this is a document node (top-level section) or section node
    const nodeType = isTopLevel ? 'document' : 'section';
    const anchor = isTopLevel ? undefined : section.id;
    const nodeId = generateNodeId(documentPath, anchor);

    // Create the node
    const node: GraphNode = {
      id: nodeId,
      type: nodeType,
      path: documentPath,
      ...(anchor && { anchor }),
      title: section.title,
      wordCount: section.wordCount,
      category: deriveCategory(documentPath),
      inboundLinks: [],
      outboundLinks: [],
    };

    nodes[nodeId] = node;

    // Register in path lookup for document nodes
    if (isTopLevel) {
      // Register multiple path variants for resolution
      const normalizedPath = documentPath.replace(/\\/g, '/').replace(/^docs\//, '');
      pathToNodeId.set(normalizedPath, nodeId);
      pathToNodeId.set(normalizedPath.replace(/\.md$/i, ''), nodeId);
      
      // Also register without leading path segments for relative links
      const filename = normalizedPath.split('/').pop() || '';
      if (filename && filename !== normalizedPath) {
        pathToNodeId.set(filename, nodeId);
        pathToNodeId.set(filename.replace(/\.md$/i, ''), nodeId);
      }
    }

    // Extract links from this section's content
    const sectionLinks = extractLinksFromContent(section.content);
    for (const link of sectionLinks) {
      if (link.isInternal) {
        totalInternalLinks++;
        pendingLinks.push({
          fromNodeId: isTopLevel ? nodeId : generateNodeId(documentPath), // Links belong to document
          toUrl: link.url,
          text: link.text,
        });
      } else {
        totalExternalLinks++;
      }
    }

    // Recurse into child sections
    for (const child of section.children) {
      createNodesFromSection(child, documentPath, false);
    }
  }

  // Process each top-level section (which represents a document)
  for (const section of ir.children) {
    // Get the source path from the section
    const documentPath = section.source.path;
    createNodesFromSection(section, documentPath, true);
  }

  // ==========================================================================
  // Pass 2: Resolve links and build bidirectional relationships
  // ==========================================================================

  for (const pending of pendingLinks) {
    const parsed = parseInternalLink(pending.toUrl);

    if (!parsed) {
      // Invalid link format
      unresolvedLinks.push({
        from: pending.fromNodeId,
        to: pending.toUrl,
        reason: 'invalid-format',
      });
      logger.warn(`Invalid link format: ${pending.fromNodeId} → ${pending.toUrl}`);
      continue;
    }

    // Try to resolve the target document
    let targetNodeId: string | undefined;

    // Try multiple path variants
    const pathVariants = [
      parsed.path,
      parsed.path.replace(/\.md$/i, ''),
      parsed.path.replace(/^\//, ''),
      parsed.path.replace(/^\.\//, ''),
    ];

    for (const variant of pathVariants) {
      if (pathToNodeId.has(variant)) {
        targetNodeId = pathToNodeId.get(variant);
        break;
      }
    }

    // If not found, try to construct the ID directly
    if (!targetNodeId) {
      const constructedId = generateNodeId(parsed.path, parsed.anchor);
      if (nodes[constructedId]) {
        targetNodeId = constructedId;
      }
    }

    if (!targetNodeId || !nodes[targetNodeId]) {
      // Document not found
      unresolvedLinks.push({
        from: pending.fromNodeId,
        to: pending.toUrl,
        reason: 'document-not-found',
      });
      logger.warn(`Unresolved link: ${pending.fromNodeId} → ${pending.toUrl} (document not found)`);
      continue;
    }

    // If there's an anchor, check if section exists
    if (parsed.anchor) {
      const sectionNodeId = targetNodeId + '#' + parsed.anchor;
      if (nodes[sectionNodeId]) {
        // Link to specific section
        targetNodeId = sectionNodeId;
      } else {
        // Fallback to document level with warning
        logger.warn(`Unresolved anchor: ${pending.fromNodeId} → ${pending.toUrl}#${parsed.anchor} (fallback to document)`);
      }
    }

    // Add bidirectional link relationship
    const fromNode = nodes[pending.fromNodeId];
    const toNode = nodes[targetNodeId];

    if (fromNode && toNode) {
      // Avoid duplicates
      if (!fromNode.outboundLinks.includes(targetNodeId)) {
        fromNode.outboundLinks.push(targetNodeId);
      }
      if (!toNode.inboundLinks.includes(pending.fromNodeId)) {
        toNode.inboundLinks.push(pending.fromNodeId);
      }
    }
  }

  // ==========================================================================
  // Compute statistics
  // ==========================================================================

  let documentCount = 0;
  let sectionCount = 0;
  let linkCount = 0;

  for (const node of Object.values(nodes)) {
    if (node.type === 'document') {
      documentCount++;
    } else {
      sectionCount++;
    }
    linkCount += node.outboundLinks.length;
  }

  const buildTimeMs = Date.now() - startTime;

  // Log summary
  logger.info(`IndexGraph built: ${documentCount} documents, ${sectionCount} sections, ${linkCount} links`);
  if (unresolvedLinks.length > 0) {
    logger.warn(`${unresolvedLinks.length} unresolved links (see graph.unresolvedLinks for details)`);
  }

  return {
    graph: {
      nodes,
      documentCount,
      sectionCount,
      linkCount,
      unresolvedLinks,
    },
    stats: {
      totalInternalLinks,
      totalExternalLinks,
      buildTimeMs,
    },
  };
}
