/**
 * Output Module
 *
 * Provides output generation utilities:
 * - llms.txt minimal output (link list with summaries)
 * - llms-full.txt full content output
 * - llms-full-optional.txt complete content with optional sections
 * - index.md human-readable documentation index
 */

export { generateLlmsTxt } from './llms-txt-writer.js';
export type { LlmsTxtOptions, LlmsTxtResult } from './llms-txt-writer.js';

export { generateLlmsFull } from './llms-full-writer.js';
export type { LlmsFullOptions, LlmsFullResult } from './llms-full-writer.js';

export { generateIndexMd } from './index-md-writer.js';
export type { IndexMdOptions, IndexMdResult } from './index-md-writer.js';
