import { simpleGit, type SimpleGit } from 'simple-git';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { type Result, ok, err } from '../types/index.js';
import type { Repository } from '../types/index.js';

export interface CheckoutOptions {
  cacheDir: string;
  depth?: number;
}

export interface CheckoutResult {
  path: string;
  wasUpdated: boolean;
}

export async function checkout(
  repo: Repository,
  options: CheckoutOptions
): Promise<Result<CheckoutResult, Error>> {
  const targetDir = join(options.cacheDir, repo.name);
  const git: SimpleGit = simpleGit();
  const depth = options.depth ?? 1;

  try {
    // Ensure cache directory exists
    await mkdir(options.cacheDir, { recursive: true });

    if (existsSync(join(targetDir, '.git'))) {
      // Update existing clone
      console.log(`Updating ${repo.name}...`);
      const localGit: SimpleGit = simpleGit(targetDir);
      await localGit.fetch(['--depth', String(depth), 'origin', repo.branch]);
      await localGit.reset(['--hard', `origin/${repo.branch}`]);
      return ok({ path: targetDir, wasUpdated: true });
    } else {
      // Fresh shallow clone
      console.log(`Cloning ${repo.name}...`);
      await git.clone(repo.repo, targetDir, [
        '--depth', String(depth),
        '--single-branch',
        '--branch', repo.branch,
      ]);
      return ok({ path: targetDir, wasUpdated: false });
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return err(new Error(`Failed to checkout ${repo.name}: ${message}`));
  }
}
