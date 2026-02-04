import { z } from 'zod';
import type { EnvConfig } from '../types/index.js';

const EnvSchema = z.object({
  LLMS_MODEL: z.string().default('gpt-5-nano'),
  LLMS_CONCURRENCY: z.coerce.number().int().min(1).default(1),
  LLMS_MAX_SIZE: z.coerce.number().int().min(1024).default(2 * 1024 * 1024),
  LLMS_CACHE_DIR: z.string().default('.cache'),
  LLMS_OUTPUT_DIR: z.string().default('output'),
  LLMS_TOKEN_BUDGET: z.coerce.number().int().min(1000).default(100000),
  LLMS_SKIP_LLM: z.coerce.boolean().default(false),
});

export function loadEnv(): EnvConfig {
  return EnvSchema.parse(process.env);
}
