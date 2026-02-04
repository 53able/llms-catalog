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
