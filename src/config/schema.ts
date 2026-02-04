import { z } from 'zod';

export const RepositorySchema = z.object({
  name: z.string().min(1).regex(/^[a-z0-9-]+$/, 'Name must be lowercase alphanumeric with hyphens'),
  repo: z.string().url().startsWith('https://github.com/', 'Only GitHub repositories are supported'),
  branch: z.string().default('main'),
  docs_path: z.string().default('/'),
  extractors: z.array(z.enum(['markdown', 'typedoc', 'openapi'])).default(['markdown']),
  internalDomains: z.array(z.string()).default([]),
  /** Categories to mark as optional (excluded from llms-full.txt) */
  optionalCategories: z.array(z.string()).default(['contributing', 'changelog', 'community', 'team']),
  metadata: z.object({
    description: z.string().optional(),
    website: z.string().url().optional(),
  }).optional(),
});

export const ReposConfigSchema = z.object({
  version: z.literal('1'),
  repositories: z.array(RepositorySchema).min(1, 'At least one repository is required'),
});
