/**
 * IndexGraph Types for Context Indexing
 *
 * Defines the bidirectional graph structure for document link relationships:
 * - GraphNode: Document or section nodes with inbound/outbound links
 * - IndexGraph: Complete graph with nodes and statistics
 * - ContextPacket: Self-contained content unit for LLM consumption
 */

import type { IRContentNode } from '../ir/index.js';

// =============================================================================
// Link Information
// =============================================================================

/** Information about a link between nodes */
export interface LinkInfo {
  /** Target node ID */
  targetId: string;
  /** Link text */
  text: string;
  /** Whether the link is to a section anchor */
  hasAnchor: boolean;
}

// =============================================================================
// Graph Node
// =============================================================================

/** Node in the IndexGraph representing a document or section */
export interface GraphNode {
  /** Unique node ID (e.g., "/hooks/use-state" or "/hooks/use-state#examples") */
  id: string;
  /** Node type: document (top-level) or section (nested) */
  type: 'document' | 'section';
  /** Relative file path */
  path: string;
  /** Section anchor (if section node) */
  anchor?: string;
  /** Node title */
  title: string;
  /** Word count for token estimation */
  wordCount: number;
  /** Category derived from directory path */
  category: string;
  /** IDs of nodes that link TO this node */
  inboundLinks: string[];
  /** IDs of nodes that this node links TO */
  outboundLinks: string[];
}

// =============================================================================
// Unresolved Link
// =============================================================================

/** Record of an unresolved link (target not found) */
export interface UnresolvedLink {
  /** Source node ID where the link originates */
  from: string;
  /** Target URL that couldn't be resolved */
  to: string;
  /** Reason the link couldn't be resolved */
  reason: 'document-not-found' | 'anchor-not-found' | 'invalid-format';
}

// =============================================================================
// Index Graph
// =============================================================================

/** Complete bidirectional graph of document relationships */
export interface IndexGraph {
  /** All nodes indexed by ID */
  nodes: Record<string, GraphNode>;
  /** Total number of document nodes */
  documentCount: number;
  /** Total number of section nodes */
  sectionCount: number;
  /** Total number of links (edges) in the graph */
  linkCount: number;
  /** Links that couldn't be resolved */
  unresolvedLinks: UnresolvedLink[];
}

// =============================================================================
// Context Packet
// =============================================================================

/** Self-contained content unit for LLM consumption */
export interface ContextPacket {
  /** Unique packet ID (same as source document/section ID) */
  id: string;
  /** Source location information */
  source: {
    /** Source document ID */
    documentId: string;
    /** Section ID if packet was split from document */
    sectionId?: string;
  };
  /** Packet title */
  title: string;
  /** Category derived from directory path */
  category: string;
  /** Whether this packet is optional content (excluded from llms-full.txt) */
  isOptional: boolean;
  /** Word count for token estimation */
  wordCount: number;
  /** Content nodes from IR */
  content: IRContentNode[];
  /** Link references */
  links: {
    /** Internal documentation links (node IDs) */
    internal: string[];
    /** External URLs */
    external: string[];
  };
}
