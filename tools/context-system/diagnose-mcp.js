#!/usr/bin/env node

/**
 * Diagnostic script for MCP server
 */

import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const cliPath = join(__dirname, 'dist', 'cli', 'index.js');

import { existsSync } from 'node:fs';

if (existsSync(cliPath)) {
} else {
  process.exit(1);
}
try {
  await import('@modelcontextprotocol/sdk/server/mcp.js');
} catch (_e) {}

try {
  await import('zod');
} catch (_e) {}

const server = spawn('node', [cliPath, 'mcp-server'], {
  stdio: ['pipe', 'pipe', 'pipe'],
  env: { ...process.env, NODE_ENV: 'development' },
});

let outputReceived = false;
let _errorReceived = false;

// Send initialization immediately
const initMessage = {
  jsonrpc: '2.0',
  method: 'initialize',
  params: {
    protocolVersion: '0.1.0',
    capabilities: {},
    clientInfo: {
      name: 'diagnostic-client',
      version: '1.0.0',
    },
  },
  id: 0,
};

setTimeout(() => {
  server.stdin.write(`${JSON.stringify(initMessage)}\n`);
}, 100);

// Handle stdout
server.stdout.on('data', (data) => {
  outputReceived = true;
  const lines = data
    .toString()
    .split('\n')
    .filter((line) => line.trim());

  lines.forEach((line) => {
    try {
      const message = JSON.parse(line);
      if (message.result && message.id === 0) {
        // Test listing tools
        const listTools = {
          jsonrpc: '2.0',
          method: 'tools/list',
          id: 1,
        };
        server.stdin.write(`${JSON.stringify(listTools)}\n`);
      } else if (message.result && message.id === 1) {
        message.result.tools.forEach((_tool) => {});

        server.kill();
        process.exit(0);
      }
    } catch (_e) {
      // Not JSON, might be debug output
      if (line.includes('error') || line.includes('Error')) {
      }
    }
  });
});

// Handle stderr
server.stderr.on('data', (_data) => {
  _errorReceived = true;
});

// Handle server exit
server.on('exit', (code) => {
  if (code !== 0 && code !== null) {
  }
});

// Timeout after 3 seconds
setTimeout(() => {
  if (!outputReceived) {
  }
  server.kill();
  process.exit(1);
}, 3000);
