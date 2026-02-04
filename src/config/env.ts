import { z } from 'zod';
import type { EnvConfig } from '../types/index.js';

const EnvSchema = z.object({
  LLMS_MODEL: z.string().default('gpt-4o-mini'),
  LLMS_CONCURRENCY: z.coerce.number().int().min(1).default(1),
  LLMS_MAX_SIZE: z.coerce.number().int().min(1024).default(2 * 1024 * 1024),
  LLMS_CACHE_DIR: z.string().default('.cache'),
  LLMS_OUTPUT_DIR: z.string().default('output'),
  LLMS_TOKEN_BUDGET: z.coerce.number().int().min(1000).default(100000),
  LLMS_SKIP_LLM: z.coerce.boolean().default(false),
  // LLM client config
  LLMS_API_KEY: z.string().optional(),
  LLMS_MAX_RETRIES: z.coerce.number().int().min(0).max(10).default(3),
  LLMS_TIMEOUT_MS: z.coerce.number().int().min(1000).default(30000),
});

export function loadEnv(): EnvConfig {
  return EnvSchema.parse(process.env);
}
