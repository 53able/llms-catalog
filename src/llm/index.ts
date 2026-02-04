/**
 * LLM Module - Editor Integration
 *
 * Provides LLM-based document editing capabilities:
 * - Subtractive summarization (no new information added)
 * - Structured JSON output via OpenAI response_format
 * - Token management and caching
 */

// Types
export type {
  LLMClientConfig,
  LLMPacketInput,
  LLMPacketOutput,
  LLMPacketResult,
  LLMEditorOptions,
  LLMCacheEntry,
  LLMCache,
} from './types.js';

// Schemas
export {
  LLMPacketOutputSchema,
  LLMCacheEntrySchema,
  LLMCacheSchema,
  llmOutputJsonSchema,
  validateLLMOutput,
  safeValidateLLMOutput,
} from './schemas.js';

// Prompts
export {
  PROMPT_VERSION,
  SYSTEM_PROMPT,
  buildUserPrompt,
  estimateTokens,
} from './prompts.js';

// Client
export {
  LLMClient,
  createLLMClient,
  resolveApiKey,
} from './client.js';

// Cache
export {
  getCacheKey,
  getCachePath,
  loadLLMCache,
  saveLLMCache,
  getCachedOutput,
  setCacheEntry,
  getCacheStats,
} from './cache.js';

// Editor
export {
  LLMEditor,
  createLLMEditor,
  type CreateLLMEditorOptions,
} from './editor.js';
