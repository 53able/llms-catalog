/**
 * LLM Cache System
 *
 * Caches LLM outputs to avoid redundant API calls.
 * Cache key: hash(content + PROMPT_VERSION + model)
 * Location: .cache/{repo}/llm-cache.json
 */

import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { LLMCache, LLMCacheEntry, LLMPacketOutput } from './types.js';
import { LLMCacheSchema } from './schemas.js';
import { logger } from '../utils/logger.js';

// =============================================================================
// Cache Key Generation
// =============================================================================

/**
 * Generate cache key from content, prompt version, and model.
 *
 * @param content - Packet content
 * @param promptVersion - Current prompt version
 * @param model - LLM model name
 * @returns SHA256 hash as cache key
 */
export function getCacheKey(content: string, promptVersion: string, model: string): string {
  const hash = createHash('sha256');
  hash.update(content);
  hash.update(promptVersion);
  hash.update(model);
  return hash.digest('hex').slice(0, 16); // Use first 16 chars for brevity
}

// =============================================================================
// Cache File Operations
// =============================================================================

/**
 * Get cache file path for a repository.
 */
export function getCachePath(cacheDir: string, repoName: string): string {
  return join(cacheDir, repoName, 'llm-cache.json');
}

/**
 * Load LLM cache from disk.
 *
 * @param cacheDir - Base cache directory
 * @param repoName - Repository name
 * @returns LLMCache or empty cache if file doesn't exist
 */
export async function loadLLMCache(cacheDir: string, repoName: string): Promise<LLMCache> {
  const cachePath = getCachePath(cacheDir, repoName);

  try {
    const content = await readFile(cachePath, 'utf-8');
    const parsed = JSON.parse(content);
    const validated = LLMCacheSchema.safeParse(parsed);

    if (validated.success) {
      logger.info(`Loaded LLM cache: ${Object.keys(validated.data.entries).length} entries`);
      return validated.data;
    }

    logger.warn('LLM cache validation failed, starting fresh');
    return { entries: {} };
  } catch (error) {
    // File doesn't exist or is unreadable - start fresh
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.warn('Error reading LLM cache, starting fresh', { error: (error as Error).message });
    }
    return { entries: {} };
  }
}

/**
 * Save LLM cache to disk.
 *
 * @param cacheDir - Base cache directory
 * @param repoName - Repository name
 * @param cache - Cache to save
 */
export async function saveLLMCache(cacheDir: string, repoName: string, cache: LLMCache): Promise<void> {
  const cachePath = getCachePath(cacheDir, repoName);

  try {
    await mkdir(dirname(cachePath), { recursive: true });
    await writeFile(cachePath, JSON.stringify(cache, null, 2));
    logger.info(`Saved LLM cache: ${Object.keys(cache.entries).length} entries`);
  } catch (error) {
    logger.error('Failed to save LLM cache', { error: (error as Error).message });
  }
}

// =============================================================================
// Cache Entry Operations
// =============================================================================

/**
 * Get cached output for a content hash.
 *
 * @param cache - LLM cache
 * @param key - Cache key
 * @returns Cached output or undefined
 */
export function getCachedOutput(cache: LLMCache, key: string): LLMPacketOutput | undefined {
  const entry = cache.entries[key];
  return entry?.output;
}

/**
 * Set cache entry for a content hash.
 *
 * @param cache - LLM cache (mutated)
 * @param key - Cache key
 * @param output - LLM output to cache
 * @param promptVersion - Prompt version
 * @param model - Model name
 */
export function setCacheEntry(
  cache: LLMCache,
  key: string,
  output: LLMPacketOutput,
  promptVersion: string,
  model: string
): void {
  cache.entries[key] = {
    key,
    promptVersion,
    model,
    output,
    cachedAt: new Date().toISOString(),
  };
}

/**
 * Get cache statistics.
 */
export function getCacheStats(cache: LLMCache): { total: number; byModel: Record<string, number> } {
  const byModel: Record<string, number> = {};

  for (const entry of Object.values(cache.entries)) {
    byModel[entry.model] = (byModel[entry.model] || 0) + 1;
  }

  return {
    total: Object.keys(cache.entries).length,
    byModel,
  };
}
