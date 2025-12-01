#!/usr/bin/env node

import { Command } from 'commander';
import { ContextFinder, ContextGenerator, ContextLoader, ContextReader } from '../core/index.js';
import { startMCPServer } from '../mcp/server.js';
import { runDoctor } from '../template/commands/doctor.js';
// Template engine commands (for symlinks)
import { executeGenerate } from '../template/commands/generate.js';
import { listADRs } from '../template/commands/list-adrs.js';
import { mainValidate } from '../template/commands/validate.js';

const program = new Command();

program.name('context-system').description('Simplified Context Management System').version('4.0.0');

// =====================================
// Context Operations
// =====================================

program
  .command('find [pattern]')
  .description('Find context.ai files')
  .action(async (pattern) => {
    const finder = new ContextFinder();
    const files = pattern ? await finder.find(pattern) : await finder.list();

    files.forEach((_file) => {});
  });

program
  .command('read <file>')
  .description('Read and parse a context.ai file')
  .action(async (file) => {
    const reader = new ContextReader();
    const context = await reader.parseContext(file);

    if (!context) {
      return;
    }
  });

program
  .command('load <file>')
  .description('Load a specific file')
  .action(async (file) => {
    const loader = new ContextLoader();
    const loaded = await loader.loadFile(file);

    if (!loaded) {
      return;
    }
  });

// =====================================
// Validation & Generation
// =====================================

program
  .command('validate <file>')
  .description('Validate a context.ai file')
  .action(async (file) => {
    const reader = new ContextReader();
    const context = await reader.parseContext(file);

    if (context) {
    } else {
    }
  });

program
  .command('scaffold <domain>')
  .description('Scaffold a new context')
  .option('--l2 <spec>', 'Create L2 spec instead of L1')
  .action(async (domain, options) => {
    const generator = new ContextGenerator();

    try {
      if (options.l2) {
        await generator.scaffoldL2Spec(domain, options.l2);
      } else {
        await generator.scaffoldL1Domain(domain);
      }
    } catch (_error: unknown) {}
  });

// =====================================
// Template Commands (for symlinks)
// =====================================

program
  .command('generate')
  .description('Generate AI context symlinks')
  .option('-m, --mode <mode>', 'Generation mode (symlink|imports)')
  .option('--check', 'Check for drift')
  .option('--prune', 'Prune obsolete files')
  .option('--symlink-bulk', 'Create CLAUDE.md symlinks for all AI.md files')
  .option('--dry-run', 'Dry run mode')
  .option('--force', 'Force overwrite existing files')
  .action(async (options) => {
    await executeGenerate(options);
  });

program
  .command('validate-all')
  .description('Validate all AI contexts')
  .action(async () => {
    await mainValidate();
  });

program
  .command('doctor')
  .description('Run health checks')
  .action(async () => {
    await runDoctor();
  });

program
  .command('list-adrs')
  .description('List Architecture Decision Records')
  .action(async () => {
    await listADRs();
  });

// =====================================
// MCP Server
// =====================================

program
  .command('server')
  .description('Start MCP server')
  .option('-p, --port <port>', 'Server port', '3000')
  .action((options) => {
    const port = Number.parseInt(options.port, 10);
    startMCPServer(port);
  });

program
  .command('mcp-server')
  .description('Start MCP STDIO server')
  .action(async () => {
    const { startMCPStdioServer } = await import('../mcp/stdio-server.js');
    await startMCPStdioServer();
  });

program.parse(process.argv);
