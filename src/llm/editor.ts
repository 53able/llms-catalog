/**
 * LLM Editor - Batch Processing
 *
 * Processes context packets through LLM for subtractive editing:
 * - Summarization
 * - Expression unification
 * - Key point extraction
 *
 * Features:
 * - Concurrency control via p-queue
 * - Caching to avoid redundant API calls
 * - Graceful degradation on failures
 */

import PQueue from 'p-queue';
import type { ContextPacket } from '../indexer/types.js';
import type {
  LLMPacketInput,
  LLMPacketOutput,
  LLMPacketResult,
  LLMEditorOptions,
  LLMCache,
  LLMClientConfig,
} from './types.js';
import { LLMClient, createLLMClient, resolveApiKey } from './client.js';
import { PROMPT_VERSION } from './prompts.js';
import {
  loadLLMCache,
  saveLLMCache,
  getCacheKey,
  getCachedOutput,
  setCacheEntry,
} from './cache.js';
import { logger } from '../utils/logger.js';

// =============================================================================
// Content Extraction
// =============================================================================

/**
 * Extract plain text from content nodes recursively.
 */
function extractContentText(content: ContextPacket['content']): string[] {
  const lines: string[] = [];

  for (const node of content) {
    switch (node.type) {
      case 'paragraph':
        lines.push(node.text);
        break;
      case 'codeBlock':
        // Include code with language hint but don't over-emphasize
        lines.push(`\`\`\`${node.language || ''}\n${node.code}\n\`\`\``);
        break;
      case 'list':
        for (const item of node.items) {
          const prefix = node.ordered ? '1.' : '-';
          // Extract text from list item content recursively
          const itemText = extractContentText(item.content).join(' ');
          lines.push(`${prefix} ${itemText}`);
        }
        break;
      case 'blockquote':
        // Extract text from blockquote content recursively
        const quoteText = extractContentText(node.content).join(' ');
        lines.push(`> ${quoteText}`);
        break;
      case 'table':
        // Simple table representation
        if (node.headers.length > 0) {
          lines.push(`| ${node.headers.join(' | ')} |`);
        }
        for (const row of node.rows) {
          lines.push(`| ${row.join(' | ')} |`);
        }
        break;
    }
  }

  return lines;
}

/**
 * Extract plain text content from a ContextPacket.
 * Converts IR content nodes to plain text for LLM processing.
 */
function extractPlainText(packet: ContextPacket): string {
  return extractContentText(packet.content).join('\n\n');
}

/**
 * Convert ContextPacket to LLMPacketInput.
 */
function packetToInput(packet: ContextPacket): LLMPacketInput {
  return {
    id: packet.id,
    title: packet.title,
    category: packet.category,
    content: extractPlainText(packet),
    wordCount: packet.wordCount,
  };
}

// =============================================================================
// LLM Editor Class
// =============================================================================

export class LLMEditor {
  private client: LLMClient;
  private options: LLMEditorOptions;
  private cache: LLMCache;
  private queue: PQueue;

  constructor(client: LLMClient, options: LLMEditorOptions) {
    this.client = client;
    this.options = options;
    this.cache = { entries: {} };
    this.queue = new PQueue({ concurrency: options.concurrency });
  }

  /**
   * Load cache from disk before processing.
   */
  async loadCache(): Promise<void> {
    this.cache = await loadLLMCache(this.options.cacheDir, this.options.repoName);
  }

  /**
   * Save cache to disk after processing.
   */
  async saveCache(): Promise<void> {
    await saveLLMCache(this.options.cacheDir, this.options.repoName, this.cache);
  }

  /**
   * Process a batch of context packets through the LLM.
   *
   * @param packets - Context packets to process
   * @returns Map of packet ID to LLM output (or undefined if failed/skipped)
   */
  async processPackets(packets: ContextPacket[]): Promise<Map<string, LLMPacketResult>> {
    const results = new Map<string, LLMPacketResult>();
    const inputs = packets.map(packetToInput);

    logger.info(`Processing ${inputs.length} packets through LLM`, {
      concurrency: this.options.concurrency,
      model: this.options.model,
    });

    // Stats tracking
    let cacheHits = 0;
    let apiCalls = 0;
    let failures = 0;

    // Queue all packets for processing
    const tasks = inputs.map((input) =>
      this.queue.add(async () => {
        const result = await this.processOne(input);
        results.set(input.id, result);

        if (result.fromCache) {
          cacheHits++;
        } else if (result.success) {
          apiCalls++;
        } else {
          failures++;
        }
      })
    );

    // Wait for all to complete
    await Promise.all(tasks);

    logger.info('LLM processing complete', {
      total: inputs.length,
      cacheHits,
      apiCalls,
      failures,
    });

    return results;
  }

  /**
   * Process a single packet, checking cache first.
   */
  private async processOne(input: LLMPacketInput): Promise<LLMPacketResult> {
    const cacheKey = getCacheKey(
      input.content,
      this.client.getPromptVersion(),
      this.client.getModel()
    );

    // Check cache first
    const cached = getCachedOutput(this.cache, cacheKey);
    if (cached) {
      logger.debug(`Cache hit for ${input.id}`);
      return {
        id: input.id,
        success: true,
        output: cached,
        fromCache: true,
      };
    }

    // Process through LLM
    const output = await this.client.processPacket(input, this.options.maxInputTokens);

    if (output) {
      // Cache successful result
      setCacheEntry(
        this.cache,
        cacheKey,
        output,
        this.client.getPromptVersion(),
        this.client.getModel()
      );

      return {
        id: input.id,
        success: true,
        output,
        fromCache: false,
      };
    }

    return {
      id: input.id,
      success: false,
      error: 'LLM processing failed',
    };
  }

  /**
   * Get processing statistics.
   */
  getStats(): { processed: number; pending: number } {
    return {
      processed: this.queue.size,
      pending: this.queue.pending,
    };
  }
}

// =============================================================================
// Factory Function
// =============================================================================

/** Options for creating LLM editor from environment */
export interface CreateLLMEditorOptions {
  /** Repository name */
  repoName: string;
  /** Cache directory */
  cacheDir: string;
  /** Model name */
  model: string;
  /** Concurrency level */
  concurrency: number;
  /** Max retries */
  maxRetries: number;
  /** Timeout in ms */
  timeoutMs: number;
  /** API key (optional, will check OPENAI_API_KEY) */
  apiKey?: string;
  /** Max input tokens per packet */
  maxInputTokens?: number;
}

/**
 * Create an LLM editor from configuration.
 *
 * @param options - Editor options
 * @returns LLMEditor instance or null if API key missing
 */
export function createLLMEditor(options: CreateLLMEditorOptions): LLMEditor | null {
  const apiKey = resolveApiKey(options.apiKey);

  if (!apiKey) {
    logger.warn('LLM API key not configured, LLM processing disabled');
    return null;
  }

  const clientConfig: LLMClientConfig = {
    apiKey,
    model: options.model,
    maxRetries: options.maxRetries,
    timeoutMs: options.timeoutMs,
  };

  const client = createLLMClient(clientConfig);
  if (!client) {
    return null;
  }

  const editorOptions: LLMEditorOptions = {
    concurrency: options.concurrency,
    model: options.model,
    maxInputTokens: options.maxInputTokens ?? 100000,
    cacheDir: options.cacheDir,
    repoName: options.repoName,
  };

  return new LLMEditor(client, editorOptions);
}
