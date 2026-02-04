/**
 * LLM Client for OpenAI Integration
 *
 * Wraps OpenAI SDK with:
 * - Retry logic with exponential backoff
 * - Structured JSON output via response_format
 * - Token estimation for input validation
 * - Error handling per 06-CONTEXT.md decisions
 */

import OpenAI from 'openai';
import { encode } from 'gpt-tokenizer';
import type { LLMClientConfig, LLMPacketInput, LLMPacketOutput } from './types.js';
import { llmOutputJsonSchema, safeValidateLLMOutput } from './schemas.js';
import { SYSTEM_PROMPT, buildUserPrompt, PROMPT_VERSION } from './prompts.js';
import { logger } from '../utils/logger.js';

// =============================================================================
// Constants
// =============================================================================

/** Base delay for exponential backoff (ms) */
const BASE_DELAY_MS = 1000;

/** Maximum delay between retries (ms) */
const MAX_DELAY_MS = 16000;

/** Default max input tokens (80% of gpt-4o-mini 128k limit) */
const DEFAULT_MAX_INPUT_TOKENS = 100000;

// =============================================================================
// LLM Client Class
// =============================================================================

export class LLMClient {
  private client: OpenAI;
  private config: LLMClientConfig;

  constructor(config: LLMClientConfig) {
    this.config = config;
    this.client = new OpenAI({
      apiKey: config.apiKey,
      timeout: config.timeoutMs,
    });
  }

  /**
   * Process a packet through the LLM editor.
   *
   * @param input - Packet input to process
   * @param maxInputTokens - Maximum input tokens (skip if exceeded)
   * @returns LLM output or null if failed/skipped
   */
  async processPacket(
    input: LLMPacketInput,
    maxInputTokens: number = DEFAULT_MAX_INPUT_TOKENS
  ): Promise<LLMPacketOutput | null> {
    // Check token count
    const inputTokens = this.countTokens(input.content);
    if (inputTokens > maxInputTokens) {
      logger.warn(
        `Skipping packet ${input.id}: ${inputTokens} tokens exceeds limit ${maxInputTokens}`
      );
      return null;
    }

    const userPrompt = buildUserPrompt(input.title, input.content);
    let lastError: Error | null = null;

    // Retry loop with exponential backoff
    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      try {
        const response = await this.client.chat.completions.create({
          model: this.config.model,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userPrompt },
          ],
          response_format: {
            type: 'json_schema',
            json_schema: llmOutputJsonSchema,
          },
          temperature: 0.3, // Low temperature for consistent output
        });

        const content = response.choices[0]?.message?.content;
        if (!content) {
          throw new Error('Empty response from LLM');
        }

        // Parse and validate JSON
        const parsed = JSON.parse(content);
        const validated = safeValidateLLMOutput(parsed);

        if (!validated) {
          logger.warn(
            `Schema validation failed for ${input.id}, using raw output`
          );
          // Still return the parsed data if it has the required fields
          if (parsed.summary && parsed.keyPoints && parsed.sourceReferences) {
            return parsed as LLMPacketOutput;
          }
          throw new Error('Invalid LLM output structure');
        }

        // Subtractive check: summary should be shorter than original
        if (validated.summary.length > input.content.length) {
          logger.warn(`Summary longer than original for ${input.id}`);
        }

        return validated;
      } catch (error) {
        lastError = error as Error;
        const isRateLimit = this.isRateLimitError(error);
        const delay = this.calculateDelay(attempt, isRateLimit);

        if (attempt < this.config.maxRetries) {
          logger.warn(
            `LLM request failed for ${input.id}, retrying in ${delay}ms`,
            {
              attempt: attempt + 1,
              maxRetries: this.config.maxRetries,
              error: lastError.message,
            }
          );
          await this.sleep(delay);
        }
      }
    }

    logger.error(
      `LLM processing failed for ${input.id} after ${this.config.maxRetries + 1} attempts`,
      {
        error: lastError?.message,
      }
    );
    return null;
  }

  /**
   * Count tokens in text using gpt-tokenizer.
   */
  countTokens(text: string): number {
    return encode(text).length;
  }

  /**
   * Get the prompt version for cache keys.
   */
  getPromptVersion(): string {
    return PROMPT_VERSION;
  }

  /**
   * Get the model name for cache keys.
   */
  getModel(): string {
    return this.config.model;
  }

  // ===========================================================================
  // Private Helpers
  // ===========================================================================

  private isRateLimitError(error: unknown): boolean {
    if (error instanceof OpenAI.RateLimitError) return true;
    if (error instanceof Error && error.message.includes('429')) return true;
    return false;
  }

  private calculateDelay(attempt: number, isRateLimit: boolean): number {
    // Exponential backoff: 1s, 2s, 4s, 8s...
    const baseDelay = BASE_DELAY_MS * Math.pow(2, attempt);
    // Rate limit errors get longer delays
    const delay = isRateLimit ? baseDelay * 2 : baseDelay;
    return Math.min(delay, MAX_DELAY_MS);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// =============================================================================
// Factory Function
// =============================================================================

/**
 * Create an LLM client from environment configuration.
 *
 * @param config - Client configuration
 * @returns LLMClient instance or null if API key missing
 */
export function createLLMClient(config: LLMClientConfig): LLMClient | null {
  if (!config.apiKey) {
    logger.error(
      'LLM API key not configured (set LLMS_API_KEY or OPENAI_API_KEY)'
    );
    return null;
  }

  return new LLMClient(config);
}

/**
 * Resolve API key from environment.
 * Prefers LLMS_API_KEY, falls back to OPENAI_API_KEY.
 */
export function resolveApiKey(llmsApiKey?: string): string | undefined {
  return llmsApiKey || process.env.OPENAI_API_KEY;
}
