#!/usr/bin/env node
import { Command } from 'commander';
import { generate } from './commands/generate.js';

const program = new Command()
  .name('llms-catalog')
  .description('Generate llms.txt catalogs from OSS documentation')
  .version('0.1.0');

program
  .command('generate')
  .description('Generate llms.txt for configured repositories')
  .option('-c, --config <path>', 'Path to repos.yaml', 'repos.yaml')
  .option('--dry-run', 'Validate config without processing')
  .action(generate);

program.parse();
