#!/usr/bin/env node

/**
 * MCP STDIO Server for Context System
 * Implements Model Context Protocol with STDIO transport
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { ContextKeywordFinder } from './context-keyword-finder.js';
import { ContextTools } from './context-tools.js';

// Initialize the context tools
const contextTools = new ContextTools();
const keywordFinder = new ContextKeywordFinder();

// Create MCP server instance
const server = new McpServer({
  name: 'context-system',
  version: '4.0.0',
  capabilities: {
    tools: {},
  },
});

// Register FindContext tool (for glob patterns)
server.tool(
  'FindContext',
  'Find context.ai files matching a glob pattern',
  {
    pattern: z.string().optional().describe('Glob pattern to match (default: "**/context.ai")'),
  },
  async ({ pattern }) => {
    try {
      const files = await contextTools.findContext(pattern);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(files, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error finding contexts: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }
);

// Register FindContextByKeyword tool (much easier for AI agents!)
server.tool(
  'FindContextByKeyword',
  'Find context.ai files by keywords - searches in load_if patterns, domain, tags, and descriptions',
  {
    keywords: z
      .array(z.string())
      .describe('Keywords to search for (e.g., ["auth", "login", "jwt"])'),
  },
  async ({ keywords }) => {
    try {
      const matches = await keywordFinder.findByKeywords(keywords);

      // Return top matches with relevance info
      const results = matches.slice(0, 5).map((match) => ({
        path: match.path,
        domain: match.domain,
        description: match.description,
        relevance_score: match.score,
        matched_in: match.matches,
      }));

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                found: matches.length,
                top_matches: results,
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error searching by keywords: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }
);

// Register ReadContext tool
server.tool(
  'ReadContext',
  'Read and parse a context.ai file',
  {
    path: z.string().describe('Path to the context.ai file'),
  },
  async ({ path }) => {
    try {
      const context = await contextTools.readContext(path);
      if (!context) {
        return {
          content: [
            {
              type: 'text',
              text: 'Context file not found or invalid',
            },
          ],
        };
      }
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(context, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error reading context: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }
);

// Register LoadFile tool
server.tool(
  'LoadFile',
  'Load a specific file and return its content',
  {
    path: z.string().describe('Path to the file to load'),
  },
  async ({ path }) => {
    try {
      const file = await contextTools.loadFile(path);
      if (!file) {
        return {
          content: [
            {
              type: 'text',
              text: 'File not found or could not be loaded',
            },
          ],
        };
      }
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(file, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error loading file: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }
);

// Register LoadFiles tool
server.tool(
  'LoadFiles',
  'Load multiple files and return their contents',
  {
    paths: z.array(z.string()).describe('Array of file paths to load'),
  },
  async ({ paths }) => {
    try {
      const files = await contextTools.loadFiles(paths);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(files, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error loading files: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }
);

// Main function to start the server
export async function startMCPStdioServer() {
  // Create STDIO transport
  const transport = new StdioServerTransport();

  // Connect server to transport
  await server.connect(transport);

  // Server is now running, but we don't log to avoid stdout/stderr issues
  // The server will handle all communication through the STDIO transport
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  startMCPStdioServer().catch((_error) => {
    // In production, we can't log errors to console for STDIO servers
    // The error will cause the process to exit with code 1
    process.exit(1);
  });
}
