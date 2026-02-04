/**
 * Zod Validation Schemas for IR Types
 *
 * Provides runtime validation for IR structures with:
 * - Discriminated unions for node types
 * - Lazy evaluation for recursive structures
 * - Strict mode to reject unknown fields
 */

import { z } from 'zod';

// =============================================================================
// Source Location Schema
// =============================================================================

export const SourceLocationSchema = z.object({
  path: z.string(),
  line: z.number().int().positive(),
}).strict();

// =============================================================================
// Base Node Schema
// =============================================================================

const BaseNodeSchema = z.object({
  source: SourceLocationSchema,
  wordCount: z.number().int().nonnegative(),
});

// =============================================================================
// Inline Node Schemas
// =============================================================================

export const IRInlineCodeSchema = BaseNodeSchema.extend({
  type: z.literal('inlineCode'),
  code: z.string(),
}).strict();

export const IRLinkSchema = BaseNodeSchema.extend({
  type: z.literal('link'),
  text: z.string(),
  url: z.string(),
  isInternal: z.boolean(),
}).strict();

export const IRInlineNodeSchema = z.discriminatedUnion('type', [
  IRLinkSchema,
  IRInlineCodeSchema,
]);

// =============================================================================
// Content Node Schemas
// =============================================================================

export const IRParagraphSchema = BaseNodeSchema.extend({
  type: z.literal('paragraph'),
  text: z.string(),
  inlines: z.array(IRInlineNodeSchema),
}).strict();

export const IRCodeBlockSchema = BaseNodeSchema.extend({
  type: z.literal('codeBlock'),
  language: z.string().nullable(),
  code: z.string(),
  meta: z.string().nullable(),
}).strict();

export const IRTableSchema = BaseNodeSchema.extend({
  type: z.literal('table'),
  headers: z.array(z.string()),
  alignments: z.array(z.enum(['left', 'center', 'right']).nullable()),
  rows: z.array(z.array(z.string())),
}).strict();

// Forward declarations for recursive types
export const IRContentNodeSchema: z.ZodType<ContentNodeType> = z.lazy(() =>
  z.discriminatedUnion('type', [
    IRParagraphSchema,
    IRCodeBlockSchema,
    IRListSchema,
    IRTableSchema,
    IRBlockquoteSchema,
  ])
);

export const IRListItemSchema = BaseNodeSchema.extend({
  type: z.literal('listItem'),
  content: z.array(IRContentNodeSchema),
  checked: z.boolean().nullable(),
}).strict();

export const IRListSchema = BaseNodeSchema.extend({
  type: z.literal('list'),
  ordered: z.boolean(),
  start: z.number().int().positive().nullable(),
  items: z.array(IRListItemSchema),
}).strict();

export const IRBlockquoteSchema = BaseNodeSchema.extend({
  type: z.literal('blockquote'),
  content: z.array(IRContentNodeSchema),
}).strict();

// =============================================================================
// Section Schema (Recursive)
// =============================================================================

// Type for lazy evaluation
type SectionType = z.infer<typeof BaseSectionSchema> & {
  children: SectionType[];
};

const BaseSectionSchema = BaseNodeSchema.extend({
  type: z.literal('section'),
  id: z.string(),
  title: z.string(),
  level: z.number().int().min(1).max(6),
  content: z.array(IRContentNodeSchema),
});

export const IRSectionSchema: z.ZodType<SectionType> = BaseSectionSchema.extend({
  children: z.lazy(() => z.array(IRSectionSchema)),
}).strict();

// =============================================================================
// Document Schema
// =============================================================================

export const DocumentMetadataSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  sidebar_label: z.string().optional(),
}).passthrough(); // Allow additional frontmatter fields

export const IRDocumentSchema = BaseNodeSchema.extend({
  type: z.literal('document'),
  id: z.string(),
  title: z.string(),
  metadata: DocumentMetadataSchema,
  children: z.array(IRSectionSchema),
}).strict();

// =============================================================================
// Union Schema for All Nodes
// =============================================================================

// Content node type for lazy evaluation
type ContentNodeType =
  | z.infer<typeof IRParagraphSchema>
  | z.infer<typeof IRCodeBlockSchema>
  | z.infer<typeof IRTableSchema>
  | (z.infer<typeof BaseNodeSchema> & {
      type: 'list';
      ordered: boolean;
      start: number | null;
      items: Array<z.infer<typeof BaseNodeSchema> & {
        type: 'listItem';
        content: ContentNodeType[];
        checked: boolean | null;
      }>;
    })
  | (z.infer<typeof BaseNodeSchema> & {
      type: 'blockquote';
      content: ContentNodeType[];
    });

export const IRNodeSchema = z.union([
  IRDocumentSchema,
  IRSectionSchema,
  IRParagraphSchema,
  IRCodeBlockSchema,
  IRLinkSchema,
  IRListSchema,
  IRListItemSchema,
  IRTableSchema,
  IRBlockquoteSchema,
  IRInlineCodeSchema,
]);

// =============================================================================
// Inferred Types (for type-safe usage)
// =============================================================================

export type ValidatedIRDocument = z.infer<typeof IRDocumentSchema>;
export type ValidatedIRSection = z.infer<typeof IRSectionSchema>;
export type ValidatedIRNode = z.infer<typeof IRNodeSchema>;
