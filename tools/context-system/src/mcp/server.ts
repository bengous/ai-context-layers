/**
 * Simplified MCP Server for Context System
 */

import express, { type Express } from 'express';
import { ContextTools } from './context-tools.js';

export function startMCPServer(port = 3000): Express {
  const app = express();
  app.use(express.json());

  const contextTools = new ContextTools();

  /**
   * Health check endpoint
   */
  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'context-system',
      version: '4.0.0',
    });
  });

  /**
   * List available tools
   */
  app.get('/tools', (_req, res) => {
    res.json({
      tools: contextTools.getToolDefinitions(),
    });
  });

  /**
   * Execute a tool
   */
  app.post('/execute', async (req, res) => {
    const { tool, args } = req.body;

    try {
      let result: unknown;

      switch (tool) {
        case 'FindContext':
          result = await contextTools.findContext(args?.pattern);
          break;

        case 'ReadContext':
          if (!args?.path) {
            res.status(400).json({ error: 'Path required' });
            return;
          }
          result = await contextTools.readContext(args.path);
          break;

        case 'LoadFile':
          if (!args?.path) {
            res.status(400).json({ error: 'Path required' });
            return;
          }
          result = await contextTools.loadFile(args.path);
          break;

        case 'LoadFiles':
          if (!args?.paths || !Array.isArray(args.paths)) {
            res.status(400).json({ error: 'Paths array required' });
            return;
          }
          result = await contextTools.loadFiles(args.paths);
          break;

        default:
          res.status(400).json({ error: `Unknown tool: ${tool}` });
          return;
      }

      res.json({ success: true, result });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  app.listen(port, () => {
    contextTools.getToolDefinitions().forEach((_tool) => {});
  });

  return app;
}
