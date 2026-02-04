import { readFile } from 'node:fs/promises';
import { parse as parseYaml } from 'yaml';
import { ZodError } from 'zod';
import { ReposConfigSchema } from './schema.js';
import type { ReposConfig } from '../types/index.js';
import { type Result, ok, err } from '../types/index.js';

function formatZodError(error: ZodError): string {
  return error.errors.map(e => 
    `  - ${e.path.join('.')}: ${e.message}`
  ).join('\n');
}

export async function loadReposConfig(configPath: string): Promise<Result<ReposConfig, Error>> {
  try {
    const content = await readFile(configPath, 'utf-8');
    const parsed = parseYaml(content);
    const validated = ReposConfigSchema.parse(parsed);
    return ok(validated);
  } catch (e) {
    if (e instanceof ZodError) {
      return err(new Error(`Invalid repos.yaml:\n${formatZodError(e)}`));
    }
    if (e instanceof Error && 'code' in e && e.code === 'ENOENT') {
      return err(new Error(`Config file not found: ${configPath}`));
    }
    return err(e instanceof Error ? e : new Error(String(e)));
  }
}
