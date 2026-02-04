/**
 * IR (Intermediate Representation) Module
 *
 * Exports types and schemas for Markdown extraction intermediate representation.
 */

// Types
export type {
  SourceLocation,
  IRNodeType,
  IRNodeBase,
  DocumentMetadata,
  IRDocument,
  IRSection,
  IRParagraph,
  IRCodeBlock,
  IRLink,
  IRList,
  IRListItem,
  IRTable,
  IRBlockquote,
  IRInlineCode,
  IRInlineNode,
  IRContentNode,
  IRNode,
} from './types.js';

// Schemas
export {
  SourceLocationSchema,
  IRInlineCodeSchema,
  IRLinkSchema,
  IRInlineNodeSchema,
  IRParagraphSchema,
  IRCodeBlockSchema,
  IRTableSchema,
  IRListItemSchema,
  IRListSchema,
  IRBlockquoteSchema,
  IRSectionSchema,
  DocumentMetadataSchema,
  IRDocumentSchema,
  IRContentNodeSchema,
  IRNodeSchema,
} from './schema.js';

// Validated types (inferred from schemas)
export type {
  ValidatedIRDocument,
  ValidatedIRSection,
  ValidatedIRNode,
} from './schema.js';
