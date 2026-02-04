/**
 * Zod Validation Schemas for IndexGraph Types
 *
 * Provides runtime validation for:
 * - GraphNode and IndexGraph structures
 * - ContextPacket for LLM consumption
 * - Uses z.record() for JSON-serializable maps
 */

import { z } from 'zod';
import { IRContentNodeSchema } from '../ir/index.js';

// =============================================================================
// Link Information Schema
// =============================================================================

export const LinkInfoSchema = z.object({
  targetId: z.string(),
  text: z.string(),
  hasAnchor: z.boolean(),
}).strict();

// =============================================================================
// Graph Node Schema
// =============================================================================

export const GraphNodeSchema = z.object({
  id: z.string(),
  type: z.enum(['document', 'section']),
  path: z.string(),
  anchor: z.string().optional(),
  title: z.string(),
  wordCount: z.number().int().nonnegative(),
  category: z.string(),
  inboundLinks: z.array(z.string()),
  outboundLinks: z.array(z.string()),
}).strict();

// =============================================================================
// Unresolved Link Schema
// =============================================================================

export const UnresolvedLinkSchema = z.object({
  from: z.string(),
  to: z.string(),
  reason: z.enum(['document-not-found', 'anchor-not-found', 'invalid-format']),
}).strict();

// =============================================================================
// Index Graph Schema
// =============================================================================

export const IndexGraphSchema = z.object({
  nodes: z.record(z.string(), GraphNodeSchema),
  documentCount: z.number().int().nonnegative(),
  sectionCount: z.number().int().nonnegative(),
  linkCount: z.number().int().nonnegative(),
  unresolvedLinks: z.array(UnresolvedLinkSchema),
}).strict();

// =============================================================================
// Context Packet Schema
// =============================================================================

export const ContextPacketSourceSchema = z.object({
  documentId: z.string(),
  sectionId: z.string().optional(),
}).strict();

export const ContextPacketLinksSchema = z.object({
  internal: z.array(z.string()),
  external: z.array(z.string()),
}).strict();

export const ContextPacketSchema = z.object({
  id: z.string(),
  source: ContextPacketSourceSchema,
  title: z.string(),
  category: z.string(),
  wordCount: z.number().int().nonnegative(),
  content: z.array(IRContentNodeSchema),
  links: ContextPacketLinksSchema,
}).strict();

// =============================================================================
// Inferred Types (for type-safe usage)
// =============================================================================

export type ValidatedGraphNode = z.infer<typeof GraphNodeSchema>;
export type ValidatedIndexGraph = z.infer<typeof IndexGraphSchema>;
export type ValidatedContextPacket = z.infer<typeof ContextPacketSchema>;
