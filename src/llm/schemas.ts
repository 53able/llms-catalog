/**
 * LLM Schemas for Structured Output
 *
 * Defines Zod schemas for validating LLM outputs and generates
 * JSON schema for OpenAI's response_format feature.
 */

import { z } from 'zod';

// =============================================================================
// Zod Schemas
// =============================================================================

/** Schema for LLM packet output validation */
export const LLMPacketOutputSchema = z.object({
  summary: z
    .string()
    .min(10)
    .max(500)
    .describe('1-2 sentence summary derived ONLY from source content'),
  keyPoints: z
    .array(z.string())
    .min(1)
    .max(5)
    .describe('3-5 key points as bullet items'),
  sourceReferences: z
    .array(z.string())
    .min(1)
    .describe('Citations from original text'),
});

/** Schema for LLM cache entry */
export const LLMCacheEntrySchema = z.object({
  key: z.string(),
  promptVersion: z.string(),
  model: z.string(),
  output: LLMPacketOutputSchema,
  cachedAt: z.string(),
});

/** Schema for LLM cache file */
export const LLMCacheSchema = z.object({
  entries: z.record(LLMCacheEntrySchema),
});

// =============================================================================
// JSON Schema for OpenAI response_format
// =============================================================================

/**
 * JSON schema for OpenAI structured output.
 * Used with response_format: { type: "json_schema", json_schema: {...} }
 *
 * This guarantees the LLM output conforms to our expected structure.
 */
export const llmOutputJsonSchema = {
  name: 'packet_summary',
  strict: true,
  schema: {
    type: 'object',
    properties: {
      summary: {
        type: 'string',
        description:
          '1-2 sentence summary derived ONLY from the provided content. Must not add any new information.',
      },
      keyPoints: {
        type: 'array',
        items: { type: 'string' },
        description:
          '3-5 key points extracted from the content. Each point must be traceable to the source.',
      },
      sourceReferences: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Direct quotes or paraphrases from the original text that the summary is based on.',
      },
    },
    required: ['summary', 'keyPoints', 'sourceReferences'],
    additionalProperties: false,
  },
} as const;

// =============================================================================
// Validation Helpers
// =============================================================================

/** Validate LLM output with Zod schema */
export function validateLLMOutput(
  data: unknown
): z.infer<typeof LLMPacketOutputSchema> {
  return LLMPacketOutputSchema.parse(data);
}

/** Safe validation that returns null on failure */
export function safeValidateLLMOutput(
  data: unknown
): z.infer<typeof LLMPacketOutputSchema> | null {
  const result = LLMPacketOutputSchema.safeParse(data);
  return result.success ? result.data : null;
}
