/**
 * Output Module
 *
 * Provides output generation utilities:
 * - llms.txt minimal output (without LLM summaries)
 * - (Future: llms-full.txt, llms-full-optional.txt)
 */

export { generateLlmsTxt } from './llms-txt-writer.js';
export type { LlmsTxtOptions, LlmsTxtResult } from './llms-txt-writer.js';
