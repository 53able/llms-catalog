import { loadReposConfig, loadEnv } from '../config/index.js';
import { checkout } from '../git/checkout.js';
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

  // Checkout each repository
  for (const repo of config.repositories) {
    logger.info(`Processing repository: ${repo.name}`);

    const checkoutResult = await checkout(repo, {
      cacheDir: env.LLMS_CACHE_DIR,
    });

    if (isErr(checkoutResult)) {
      logger.error(`Failed to checkout ${repo.name}`, {
        error: checkoutResult.error.message,
      });
      continue; // Continue with other repos
    }

    const { path, wasUpdated } = checkoutResult.data;
    logger.info(`Checkout complete: ${repo.name}`, {
      path,
      action: wasUpdated ? 'updated' : 'cloned',
    });
  }

  logger.info('Generate complete');
  console.log(`\nRepositories available in ${env.LLMS_CACHE_DIR}/`);
}
