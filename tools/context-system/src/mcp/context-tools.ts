import { ContextFinder } from '../core/ContextFinder.js';
import { ContextLoader, type LoadedFile } from '../core/ContextLoader.js';
import { ContextReader } from '../core/ContextReader.js';
import type { ContextAIFile } from '../types.js';

/**
 * MCP Tools for AI agents to control context loading
 */
export class ContextTools {
  private finder: ContextFinder;
  private reader: ContextReader;
  private loader: ContextLoader;

  constructor() {
    this.finder = new ContextFinder();
    this.reader = new ContextReader();
    this.loader = new ContextLoader();
  }

  /**
   * Find context.ai files matching a pattern
   */
  async findContext(pattern?: string): Promise<{ files: string[] }> {
    const files = pattern ? await this.finder.find(pattern) : await this.finder.list();

    return { files };
  }

  /**
   * Read and parse a context.ai file
   */
  async readContext(path: string): Promise<
    | {
        domain: string;
        description: string;
        load_if: string[];
        pathways: ContextAIFile['pathways'];
      }
    | { error: string }
  > {
    const context = await this.reader.parseContext(path);

    if (!context) {
      return { error: 'Invalid or missing context.ai file' };
    }

    return {
      domain: context.domain,
      description: context.description,
      load_if: context.load_if,
      pathways: context.pathways,
    };
  }

  /**
   * Load a specific file
   */
  async loadFile(path: string): Promise<LoadedFile | { error: string }> {
    const loaded = await this.loader.loadFile(path);

    if (!loaded) {
      return { error: `Failed to load file: ${path}` };
    }

    return loaded;
  }

  /**
   * Load multiple files
   */
  async loadFiles(paths: string[]): Promise<{ files: (LoadedFile | null)[]; totalTokens: number }> {
    const files = await this.loader.loadFiles(paths);

    const totalTokens = files.reduce((sum, f) => sum + (f?.tokens || 0), 0);

    return { files, totalTokens };
  }

  /**
   * Resolve a path relative to a context file
   */
  resolvePath(contextPath: string, relativePath: string): string {
    return this.loader.resolvePath(contextPath, relativePath);
  }

  /**
   * Get tool definitions for MCP
   */
  getToolDefinitions() {
    return [
      {
        name: 'FindContext',
        description: 'Find context.ai files matching a pattern',
        inputSchema: {
          type: 'object',
          properties: {
            pattern: {
              type: 'string',
              description: 'Glob pattern to match (e.g., "**/auth/**/context.ai")',
            },
          },
        },
      },
      {
        name: 'ReadContext',
        description: 'Read and parse a context.ai file to see available pathways',
        inputSchema: {
          type: 'object',
          properties: {
            path: {
              type: 'string',
              description: 'Path to the context.ai file',
            },
          },
          required: ['path'],
        },
      },
      {
        name: 'LoadFile',
        description: 'Load a specific documentation file',
        inputSchema: {
          type: 'object',
          properties: {
            path: {
              type: 'string',
              description: 'Path to the file to load',
            },
          },
          required: ['path'],
        },
      },
      {
        name: 'LoadFiles',
        description: 'Load multiple documentation files',
        inputSchema: {
          type: 'object',
          properties: {
            paths: {
              type: 'array',
              items: { type: 'string' },
              description: 'Array of file paths to load',
            },
          },
          required: ['paths'],
        },
      },
    ];
  }
}
