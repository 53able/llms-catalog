/**
 * ContextPackager
 *
 * Converts IR documents into self-contained context packets:
 * - 1 document = 1 packet (unless exceeds threshold)
 * - Documents > threshold are split at h2 level
 * - Recursive splitting at h3 if still too large
 * - Extracts internal/external link metadata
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
import type { ContextPacket, IndexGraph } from './types.js';
import { logger } from '../utils/logger.js';

// =============================================================================
// Types
// =============================================================================

/** Options for packaging context */
export interface PackageOptions {
  /** Word count threshold for splitting (default: 5000) */
  splitThreshold?: number;
  /** Include external links in packet metadata (default: true) */
  includeExternalLinks?: boolean;
  /** Categories to mark as optional (case-insensitive comparison) */
  optionalCategories?: string[];
}

/** Result of packaging context */
export interface PackageResult {
  /** Generated context packets */
  packets: ContextPacket[];
  /** Packaging statistics */
  stats: {
    /** Total number of packets created */
    totalPackets: number;
    /** Number of documents that were split */
    splitDocuments: number;
    /** Total word count across all packets */
    totalWordCount: number;
    /** Average packet size in words */
    averagePacketSize: number;
  };
}

// =============================================================================
// Link Extraction
// =============================================================================

/**
 * Extract all links from content nodes recursively.
 */
function extractLinksFromContent(content: IRContentNode[]): IRLink[] {
  const links: IRLink[] = [];

  for (const node of content) {
    switch (node.type) {
      case 'paragraph':
        for (const inline of (node as IRParagraph).inlines) {
          if (inline.type === 'link') {
            links.push(inline as IRLink);
          }
        }
        break;

      case 'list':
        for (const item of (node as IRList).items) {
          links.push(...extractLinksFromContent(item.content));
        }
        break;

      case 'blockquote':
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

/**
 * Partition links into internal and external arrays.
 */
function partitionLinks(
  links: IRLink[],
  includeExternal: boolean
): { internal: string[]; external: string[] } {
  const internal = new Set<string>();
  const external = new Set<string>();

  for (const link of links) {
    if (link.isInternal) {
      // Normalize internal link URL to node ID format
      const normalized = normalizeInternalUrl(link.url);
      if (normalized) {
        internal.add(normalized);
      }
    } else if (includeExternal) {
      external.add(link.url);
    }
  }

  return {
    internal: Array.from(internal),
    external: Array.from(external),
  };
}

/**
 * Normalize an internal URL to a node ID format.
 */
function normalizeInternalUrl(url: string): string | null {
  if (!url || url.startsWith('http://') || url.startsWith('https://') || url.startsWith('mailto:')) {
    return null;
  }

  // Remove leading ./ or /
  let normalized = url.replace(/^\.\//, '').replace(/^\//, '');

  // Remove .md extension
  normalized = normalized.replace(/\.md$/i, '');

  // Remove leading docs/
  normalized = normalized.replace(/^docs\//, '');

  // Add leading slash
  return '/' + normalized;
}

// =============================================================================
// Category Derivation
// =============================================================================

/**
 * Derive category from file path.
 */
function deriveCategory(path: string): string {
  const normalizedPath = path.replace(/\\/g, '/');
  const withoutDocs = normalizedPath.replace(/^docs\//, '');
  const segments = withoutDocs.split('/').filter(Boolean);

  if (segments.length <= 1) {
    return 'root';
  }

  return segments[0];
}

// =============================================================================
// Content Flattening
// =============================================================================

/**
 * Collect all content from a section and its children into a flat array.
 */
function flattenSectionContent(section: IRSection): IRContentNode[] {
  const content: IRContentNode[] = [];

  // Add section's direct content
  content.push(...section.content);

  // Add child sections' content recursively
  for (const child of section.children) {
    content.push(...flattenSectionContent(child));
  }

  return content;
}

// =============================================================================
// Packet Creation
// =============================================================================

/**
 * Create a context packet from a section.
 */
function createPacket(
  section: IRSection,
  documentId: string,
  sectionId: string | undefined,
  includeExternal: boolean,
  optionalCategories: string[]
): ContextPacket {
  const links = extractLinksFromSection(section);
  const { internal, external } = partitionLinks(links, includeExternal);

  const packetId = sectionId ? `${documentId}#${sectionId}` : documentId;
  const category = deriveCategory(section.source.path);
  const isOptional = optionalCategories.some(
    (opt) => opt.toLowerCase() === category.toLowerCase()
  );

  return {
    id: packetId,
    source: {
      documentId,
      ...(sectionId && { sectionId }),
    },
    title: section.title,
    category,
    isOptional,
    wordCount: section.wordCount,
    content: flattenSectionContent(section),
    links: {
      internal,
      external,
    },
  };
}

/**
 * Create packets from h3 sections when h2 section is still too large.
 */
function splitAtH3(
  section: IRSection,
  documentId: string,
  threshold: number,
  includeExternal: boolean,
  optionalCategories: string[]
): ContextPacket[] {
  const packets: ContextPacket[] = [];

  // If no h3 children, keep as-is with warning
  if (section.children.length === 0) {
    logger.warn(
      `Section "${section.title}" (${section.wordCount} words) exceeds threshold but has no subsections to split`
    );
    packets.push(createPacket(section, documentId, section.id, includeExternal, optionalCategories));
    return packets;
  }

  // Create packet for each h3 section
  for (const h3 of section.children) {
    if (h3.wordCount > threshold) {
      // Even h3 is too large - keep with warning (max 2 levels of splitting)
      logger.warn(
        `Subsection "${h3.title}" (${h3.wordCount} words) exceeds threshold after splitting`
      );
    }

    // Packet ID format: documentId#h2Id#h3Id
    const sectionId = `${section.id}#${h3.id}`;
    packets.push(createPacket(h3, documentId, sectionId, includeExternal, optionalCategories));
  }

  // Include any content directly under h2 (before h3s) as a separate packet
  if (section.content.length > 0) {
    const introContentWordCount = section.content.reduce((sum, node) => sum + node.wordCount, 0);
    if (introContentWordCount > 0) {
      const category = deriveCategory(section.source.path);
      const isOptional = optionalCategories.some(
        (opt) => opt.toLowerCase() === category.toLowerCase()
      );
      // Create a packet for the h2 intro content
      const introPacket: ContextPacket = {
        id: `${documentId}#${section.id}`,
        source: {
          documentId,
          sectionId: section.id,
        },
        title: section.title,
        category,
        isOptional,
        wordCount: introContentWordCount,
        content: [...section.content],
        links: partitionLinks(extractLinksFromContent(section.content), includeExternal),
      };
      packets.unshift(introPacket);
    }
  }

  return packets;
}

/**
 * Split a document section at h2 level.
 */
function splitAtH2(
  documentSection: IRSection,
  threshold: number,
  includeExternal: boolean,
  optionalCategories: string[]
): ContextPacket[] {
  const documentId = '/' + documentSection.source.path
    .replace(/\\/g, '/')
    .replace(/^docs\//, '')
    .replace(/\.md$/i, '');

  const packets: ContextPacket[] = [];

  // If no h2 children, return as single packet (shouldn't happen for large docs)
  if (documentSection.children.length === 0) {
    logger.warn(
      `Document "${documentSection.title}" (${documentSection.wordCount} words) exceeds threshold but has no sections to split`
    );
    packets.push(createPacket(documentSection, documentId, undefined, includeExternal, optionalCategories));
    return packets;
  }

  // Process each h2 section
  for (const h2 of documentSection.children) {
    if (h2.wordCount > threshold) {
      // h2 still too large, split at h3
      packets.push(...splitAtH3(h2, documentId, threshold, includeExternal, optionalCategories));
    } else {
      // h2 is small enough, create single packet
      packets.push(createPacket(h2, documentId, h2.id, includeExternal, optionalCategories));
    }
  }

  // Include any content directly under the document (before h2s)
  if (documentSection.content.length > 0) {
    const introContentWordCount = documentSection.content.reduce((sum, node) => sum + node.wordCount, 0);
    if (introContentWordCount > 0) {
      const category = deriveCategory(documentSection.source.path);
      const isOptional = optionalCategories.some(
        (opt) => opt.toLowerCase() === category.toLowerCase()
      );
      const introPacket: ContextPacket = {
        id: documentId,
        source: {
          documentId,
        },
        title: documentSection.title,
        category,
        isOptional,
        wordCount: introContentWordCount,
        content: [...documentSection.content],
        links: partitionLinks(extractLinksFromContent(documentSection.content), includeExternal),
      };
      packets.unshift(introPacket);
    }
  }

  return packets;
}

// =============================================================================
// Main Function
// =============================================================================

/**
 * Package IR documents into context packets.
 *
 * @param ir The root IR document containing all parsed documents
 * @param graph The IndexGraph for cross-reference (currently unused but available for future enhancements)
 * @param options Packaging options
 * @returns PackageResult with packets and statistics
 */
export function packageContext(
  ir: IRDocument,
  graph: IndexGraph,
  options?: PackageOptions
): PackageResult {
  const threshold = options?.splitThreshold ?? 5000;
  const includeExternal = options?.includeExternalLinks ?? true;
  const optionalCategories = options?.optionalCategories ?? [];

  const packets: ContextPacket[] = [];
  let splitDocuments = 0;
  let totalWordCount = 0;

  // Process each top-level section (which represents a document)
  for (const documentSection of ir.children) {
    const documentId = '/' + documentSection.source.path
      .replace(/\\/g, '/')
      .replace(/^docs\//, '')
      .replace(/\.md$/i, '');

    if (documentSection.wordCount > threshold) {
      // Large document - split at h2 level
      splitDocuments++;
      const splitPackets = splitAtH2(documentSection, threshold, includeExternal, optionalCategories);
      packets.push(...splitPackets);
      logger.info(
        `Split "${documentSection.title}" (${documentSection.wordCount} words) into ${splitPackets.length} packets`
      );
    } else {
      // Normal document - 1 packet
      packets.push(createPacket(documentSection, documentId, undefined, includeExternal, optionalCategories));
    }

    totalWordCount += documentSection.wordCount;
  }

  const averagePacketSize = packets.length > 0 ? Math.round(totalWordCount / packets.length) : 0;

  return {
    packets,
    stats: {
      totalPackets: packets.length,
      splitDocuments,
      totalWordCount,
      averagePacketSize,
    },
  };
}
