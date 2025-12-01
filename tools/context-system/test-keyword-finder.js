#!/usr/bin/env node

import { ContextKeywordFinder } from './dist/mcp/context-keyword-finder.js';

async function test() {
  const finder = new ContextKeywordFinder();
  const results = await finder.findByKeywords(['auth', 'login', 'jwt']);

  results.slice(0, 5).forEach((_match) => {});
}

test().catch((err) => {
  const message = err instanceof Error ? (err.stack ?? err.message) : String(err);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
