/**
 * LLM Types for Editor Integration
 *
 * Defines input/output interfaces for LLM-based document editing.
 * The LLM acts as a SUBTRACTIVE editor - it can only summarize
 * and unify existing content, never add new information.
 */

// =============================================================================
// LLM Client Configuration
// =============================================================================

/** Configuration for LLM client initialization */
export interface LLMClientConfig {
  /** OpenAI API key (LLMS_API_KEY or OPENAI_API_KEY) */
  apiKey: string;
  /** Model identifier (default: gpt-4o-mini) */
  model: string;
  /** Maximum retries on failure (default: 3) */
  maxRetries: number;
  /** Request timeout in milliseconds (default: 30000) */
  timeoutMs: number;
}

// =============================================================================
// LLM Packet Input/Output
// =============================================================================

/** Input to LLM editor - a context packet to be summarized */
export interface LLMPacketInput {
  /** Packet ID for tracking */
  id: string;
  /** Packet title */
  title: string;
  /** Category for grouping */
  category: string;
  /** Plain text content to summarize */
  content: string;
  /** Word count for validation */
  wordCount: number;
}

/** Output from LLM editor - structured summary with citations */
export interface LLMPacketOutput {
  /** 1-2 sentence summary derived ONLY from source content */
  summary: string;
  /** 3-5 key points as bullet items */
  keyPoints: string[];
  /** Citations from original text proving subtractive editing */
  sourceReferences: string[];
}

/** Result of processing a single packet */
export interface LLMPacketResult {
  /** Original packet ID */
  id: string;
  /** Whether LLM processing succeeded */
  success: boolean;
  /** LLM output if successful */
  output?: LLMPacketOutput;
  /** Error message if failed */
  error?: string;
  /** Whether result came from cache */
  fromCache?: boolean;
}

// =============================================================================
// LLM Editor Options
// =============================================================================

/** Options for LLM editor batch processing */
export interface LLMEditorOptions {
  /** Maximum concurrent LLM calls (default: 1) */
  concurrency: number;
  /** Model to use */
  model: string;
  /** Maximum input tokens per packet (skip if exceeded) */
  maxInputTokens: number;
  /** Cache directory for LLM outputs */
  cacheDir: string;
  /** Repository name for cache path */
  repoName: string;
}

// =============================================================================
// LLM Cache Entry
// =============================================================================

/** Cached LLM output with metadata */
export interface LLMCacheEntry {
  /** Computed cache key */
  key: string;
  /** Prompt version used */
  promptVersion: string;
  /** Model used */
  model: string;
  /** LLM output */
  output: LLMPacketOutput;
  /** Timestamp when cached */
  cachedAt: string;
}

/** LLM cache file structure */
export interface LLMCache {
  /** Cache entries keyed by hash */
  entries: Record<string, LLMCacheEntry>;
}
