/**
 * Indexer Module
 *
 * Exports types, schemas, and utilities for context indexing.
 */

// Types
export type {
  LinkInfo,
  GraphNode,
  UnresolvedLink,
  IndexGraph,
  ContextPacket,
} from './types.js';

// Schemas
export {
  LinkInfoSchema,
  GraphNodeSchema,
  UnresolvedLinkSchema,
  IndexGraphSchema,
  ContextPacketSourceSchema,
  ContextPacketLinksSchema,
  ContextPacketSchema,
} from './schema.js';

// Validated types
export type {
  ValidatedGraphNode,
  ValidatedIndexGraph,
  ValidatedContextPacket,
} from './schema.js';

// Graph builder
export { buildIndexGraph } from './graph-builder.js';
export type { BuildGraphResult } from './graph-builder.js';

// Packager
export { packageContext } from './packager.js';
export type { PackageOptions, PackageResult } from './packager.js';
