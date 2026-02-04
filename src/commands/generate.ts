import { join } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { loadReposConfig, loadEnv } from '../config/index.js';
import { checkout } from '../git/checkout.js';
import {
  buildDocumentTree,
  persistIR,
  ThresholdExceededError,
} from '../extractor/index.js';
import { buildIndexGraph, packageContext } from '../indexer/index.js';
import { applyBudget, redactContent } from '../optimizer/index.js';
import { generateLlmsTxt, generateLlmsFull, generateIndexMd } from '../output/index.js';
import { createLLMEditor } from '../llm/index.js';
import type { LLMPacketResult } from '../llm/index.js';
import { isErr } from '../types/index.js';
import { logger } from '../utils/logger.js';

interface GenerateOptions {
  config: string;
  dryRun?: boolean;
}

export async function generate(options: GenerateOptions): Promise<void> {
  logger.info('Starting llms-catalog generate', { config: options.config });

  // Load environment configuration
  const env = loadEnv();
  logger.info('Environment loaded', {
    model: env.LLMS_MODEL,
    concurrency: env.LLMS_CONCURRENCY,
    cacheDir: env.LLMS_CACHE_DIR,
    skipLLM: env.LLMS_SKIP_LLM,
  });

  // Load and validate repos.yaml
  const configResult = await loadReposConfig(options.config);
  if (isErr(configResult)) {
    logger.error('Failed to load config', { error: configResult.error.message });
    console.error(configResult.error.message);
    process.exit(1);
  }

  const config = configResult.data;
  logger.info('Config loaded', {
    repositories: config.repositories.map((r) => r.name),
  });

  if (options.dryRun) {
    logger.info('Dry run complete - config is valid');
    console.log('\nRepositories configured:');
    for (const repo of config.repositories) {
      console.log(`  - ${repo.name}: ${repo.repo} (${repo.branch})`);
    }
    return;
  }

  // Process each repository
  for (const repo of config.repositories) {
    logger.info(`Processing repository: ${repo.name}`);

    // Step 1: Checkout repository
    const checkoutResult = await checkout(repo, {
      cacheDir: env.LLMS_CACHE_DIR,
    });

    if (isErr(checkoutResult)) {
      logger.error(`Failed to checkout ${repo.name}`, {
        error: checkoutResult.error.message,
      });
      continue; // Continue with other repos
    }

    const { path: repoPath, wasUpdated } = checkoutResult.data;
    logger.info(`Checkout complete: ${repo.name}`, {
      path: repoPath,
      action: wasUpdated ? 'updated' : 'cloned',
    });

    // Step 2: Extract markdown documentation
    const docsPath = join(repoPath, repo.docs_path || '');
    logger.info(`Extracting documentation from: ${docsPath}`);

    try {
      const buildResult = await buildDocumentTree(docsPath, {
        internalDomains: repo.internalDomains,
      });

      // Log extraction stats
      const { stats } = buildResult;
      logger.info(`Extraction complete: ${repo.name}`, {
        files: stats.totalFiles,
        success: stats.successCount,
        failures: stats.failureCount,
        words: stats.totalWordCount,
        sections: stats.totalSections,
      });

      // Log any errors
      if (buildResult.errors.length > 0) {
        for (const error of buildResult.errors) {
          logger.warn(`Parse error in ${error.path}`, {
            message: error.message,
          });
        }
      }

      // Step 3: Persist IR to disk
      const irPath = join(repoPath, 'ir.json');
      const persistResult = await persistIR(buildResult.root, irPath);

      if (isErr(persistResult)) {
        logger.error(`Failed to persist IR for ${repo.name}`, {
          error: persistResult.error.message,
        });
        continue;
      }

      logger.info(`IR persisted: ${repo.name}`, {
        path: irPath,
        wordCount: buildResult.root.wordCount,
        documentCount: buildResult.root.children.length,
      });

      // Step 4: Build index graph
      logger.info('Building index graph...');
      const graphResult = buildIndexGraph(buildResult.root);
      logger.info(`  Documents: ${graphResult.graph.documentCount}`);
      logger.info(`  Sections: ${graphResult.graph.sectionCount}`);
      logger.info(`  Links: ${graphResult.stats.totalInternalLinks} internal, ${graphResult.stats.totalExternalLinks} external`);
      if (graphResult.graph.unresolvedLinks.length > 0) {
        logger.warn(`  Unresolved: ${graphResult.graph.unresolvedLinks.length}`);
      }

      // Step 5: Package context
      logger.info('Packaging context...');
      const packageResult = packageContext(buildResult.root, graphResult.graph, {
        optionalCategories: repo.optionalCategories,
      });
      logger.info(`  Packets: ${packageResult.stats.totalPackets}`);
      logger.info(`  Split documents: ${packageResult.stats.splitDocuments}`);
      logger.info(`  Average packet size: ${packageResult.stats.averagePacketSize} words`);

      // Step 6: Optimize context (budget + redaction)
      logger.info('Optimizing context...');

      // 6a: Apply token budget
      const budgetResult = applyBudget(packageResult.packets, graphResult.graph, {
        maxTokens: env.LLMS_TOKEN_BUDGET,
      });
      logger.info(`  Budget: ${budgetResult.totalTokens.toLocaleString()}/${env.LLMS_TOKEN_BUDGET.toLocaleString()} tokens (${(budgetResult.budgetUtilization * 100).toFixed(1)}%)`);
      if (budgetResult.stats.excludedCount > 0) {
        logger.warn(`  Excluded: ${budgetResult.stats.excludedCount} packets (over budget)`);
      }

      // 6b: Redact sensitive content
      const redactionResult = redactContent(budgetResult.included);
      if (redactionResult.stats.totalRedactions > 0) {
        logger.info(`  Redactions: ${redactionResult.stats.totalRedactions} total`);
        for (const [pattern, count] of Object.entries(redactionResult.stats.byPattern)) {
          logger.info(`    - ${pattern}: ${count}`);
        }
      }

      // Use redacted packets for persistence
      const finalPackets = redactionResult.packets;

      // Step 7: Persist index graph
      const cacheDir = join(env.LLMS_CACHE_DIR, repo.name);
      const graphPath = join(cacheDir, 'index-graph.json');
      await writeFile(graphPath, JSON.stringify(graphResult.graph, null, 2));
      logger.info(`Index graph saved to ${graphPath}`);

      // Step 8: Persist optimized packets
      const packetsPath = join(cacheDir, 'packets.json');
      await writeFile(packetsPath, JSON.stringify(finalPackets, null, 2));
      logger.info(`Packets saved to ${packetsPath}`);

      // Step 9: LLM Processing (if not skipped)
      let llmResults: Map<string, LLMPacketResult> | undefined;

      if (!env.LLMS_SKIP_LLM) {
        logger.info('Starting LLM processing...');

        const editor = createLLMEditor({
          repoName: repo.name,
          cacheDir: env.LLMS_CACHE_DIR,
          model: env.LLMS_MODEL,
          concurrency: env.LLMS_CONCURRENCY,
          maxRetries: env.LLMS_MAX_RETRIES,
          timeoutMs: env.LLMS_TIMEOUT_MS,
          apiKey: env.LLMS_API_KEY,
        });

        if (editor) {
          // Load cache
          await editor.loadCache();

          // Process packets
          llmResults = await editor.processPackets(finalPackets);

          // Save cache
          await editor.saveCache();

          // Log results
          const successful = [...llmResults.values()].filter((r) => r.success).length;
          const fromCache = [...llmResults.values()].filter((r) => r.fromCache).length;
          logger.info(`LLM processing complete: ${successful}/${finalPackets.length} successful (${fromCache} from cache)`);
        } else {
          logger.warn('LLM editor not available (missing API key?)');
        }
      } else {
        logger.info('LLM processing skipped (LLMS_SKIP_LLM=true)');
      }

      // Step 10: Generate llms.txt output
      logger.info('Generating llms.txt...');
      const outputDir = join(env.LLMS_OUTPUT_DIR, repo.name);
      await mkdir(outputDir, { recursive: true });

      const llmsTxtResult = generateLlmsTxt(finalPackets, {
        repoName: repo.name,
        description: repo.metadata?.description,
        llmResults,
      });

      const llmsTxtPath = join(outputDir, 'llms.txt');
      await writeFile(llmsTxtPath, llmsTxtResult.content);
      logger.info(`llms.txt saved to ${llmsTxtPath}`, {
        packets: llmsTxtResult.stats.totalPackets,
        categories: llmsTxtResult.stats.categoryCount,
        withSummaries: llmsTxtResult.stats.withSummaries,
      });

      // Step 11: Generate llms-full.txt (non-optional content)
      logger.info('Generating llms-full.txt...');
      const llmsFullResult = generateLlmsFull(finalPackets, {
        repoName: repo.name,
        description: repo.metadata?.description,
        orderedPacketIds: llmsTxtResult.orderedPacketIds,
        includeOptional: false,
      });

      const llmsFullPath = join(outputDir, 'llms-full.txt');
      await writeFile(llmsFullPath, llmsFullResult.content);

      // Size limit check (2MB = 2,097,152 bytes)
      const LLMS_FULL_SIZE_LIMIT = 2 * 1024 * 1024;
      if (llmsFullResult.sizeBytes > LLMS_FULL_SIZE_LIMIT) {
        logger.warn(`llms-full.txt exceeds 2MB limit`, {
          size: `${(llmsFullResult.sizeBytes / 1024 / 1024).toFixed(2)}MB`,
          limit: '2MB',
        });
      }

      logger.info(`llms-full.txt saved to ${llmsFullPath}`, {
        packets: llmsFullResult.stats.totalPackets,
        size: `${(llmsFullResult.sizeBytes / 1024 / 1024).toFixed(2)}MB`,
        words: llmsFullResult.stats.totalWordCount,
      });

      // Step 12: Generate llms-full-optional.txt (all content)
      logger.info('Generating llms-full-optional.txt...');
      const llmsFullOptionalResult = generateLlmsFull(finalPackets, {
        repoName: repo.name,
        description: repo.metadata?.description,
        orderedPacketIds: llmsTxtResult.orderedPacketIds,
        includeOptional: true,
      });

      const llmsFullOptionalPath = join(outputDir, 'llms-full-optional.txt');
      await writeFile(llmsFullOptionalPath, llmsFullOptionalResult.content);

      // Size limit check (5MB = 5,242,880 bytes)
      const LLMS_FULL_OPTIONAL_SIZE_LIMIT = 5 * 1024 * 1024;
      if (llmsFullOptionalResult.sizeBytes > LLMS_FULL_OPTIONAL_SIZE_LIMIT) {
        logger.warn(`llms-full-optional.txt exceeds 5MB limit`, {
          size: `${(llmsFullOptionalResult.sizeBytes / 1024 / 1024).toFixed(2)}MB`,
          limit: '5MB',
        });
      }

      logger.info(`llms-full-optional.txt saved to ${llmsFullOptionalPath}`, {
        packets: llmsFullOptionalResult.stats.totalPackets,
        optionalPackets: llmsFullOptionalResult.stats.optionalPackets,
        size: `${(llmsFullOptionalResult.sizeBytes / 1024 / 1024).toFixed(2)}MB`,
      });

      // Step 13: Generate index.md
      logger.info('Generating index.md...');
      const indexMdResult = generateIndexMd(finalPackets, graphResult.graph, {
        repoName: repo.name,
        description: repo.metadata?.description,
      });

      const indexMdPath = join(outputDir, 'index.md');
      await writeFile(indexMdPath, indexMdResult.content);
      logger.info(`index.md saved to ${indexMdPath}`, {
        categories: indexMdResult.stats.categoryCount,
        quickLinks: indexMdResult.stats.quickLinksCount,
      });

      // Summary output
      console.log(`\n${repo.name}:`);
      console.log(`  Files: ${stats.successCount}/${stats.totalFiles}`);
      console.log(`  Words: ${stats.totalWordCount.toLocaleString()}`);
      console.log(`  Sections: ${stats.totalSections}`);
      console.log(`  IR: ${irPath}`);
      console.log(`  Index Graph: ${graphPath} (${graphResult.graph.documentCount} docs, ${graphResult.graph.sectionCount} sections)`);
      console.log(`  Packets: ${packetsPath} (${budgetResult.stats.includedCount}/${packageResult.stats.totalPackets} packets)`);
      console.log(`  Tokens: ${budgetResult.totalTokens.toLocaleString()}/${env.LLMS_TOKEN_BUDGET.toLocaleString()} (${(budgetResult.budgetUtilization * 100).toFixed(1)}% budget)`);
      if (redactionResult.stats.totalRedactions > 0) {
        console.log(`  Redactions: ${redactionResult.stats.totalRedactions}`);
      }
      if (llmResults) {
        const successful = [...llmResults.values()].filter((r) => r.success).length;
        console.log(`  LLM Summaries: ${successful}/${finalPackets.length}`);
      } else {
        console.log(`  LLM Summaries: skipped`);
      }
      console.log(`  Output:`);
      console.log(`    - ${llmsTxtPath} (${llmsTxtResult.stats.categoryCount} categories)`);
      console.log(`    - ${llmsFullPath} (${(llmsFullResult.sizeBytes / 1024).toFixed(1)}KB)`);
      console.log(`    - ${llmsFullOptionalPath} (${(llmsFullOptionalResult.sizeBytes / 1024).toFixed(1)}KB)`);
      console.log(`    - ${indexMdPath}`);

    } catch (error) {
      if (error instanceof ThresholdExceededError) {
        logger.error(`Extraction aborted for ${repo.name}`, {
          failureRate: error.stats.failureRate,
          failures: error.stats.failureCount,
          total: error.stats.totalFiles,
        });
        console.error(`\n${repo.name}: Extraction aborted (${(error.stats.failureRate * 100).toFixed(0)}% failure rate)`);
      } else {
        logger.error(`Unexpected error processing ${repo.name}`, {
          error: (error as Error).message,
        });
      }
      continue;
    }
  }

  logger.info('Generate complete');
  console.log(`\nGeneration complete.`);
  console.log(`  IR files: ${env.LLMS_CACHE_DIR}/*/ir.json`);
  console.log(`  Index graphs: ${env.LLMS_CACHE_DIR}/*/index-graph.json`);
  console.log(`  Packets: ${env.LLMS_CACHE_DIR}/*/packets.json (optimized)`);
  console.log(`  LLM cache: ${env.LLMS_CACHE_DIR}/*/llm-cache.json`);
  console.log(`  Output: ${env.LLMS_OUTPUT_DIR}/*/`);
  console.log(`    - llms.txt (link list)`);
  console.log(`    - llms-full.txt (full content, ≤2MB target)`);
  console.log(`    - llms-full-optional.txt (all content, ≤5MB target)`);
  console.log(`    - index.md (documentation index)`);
}
