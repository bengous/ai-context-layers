import * as fs from 'node:fs/promises';
import * as path from 'node:path';

/**
 * Simple loader for specific files - AI decides what to load
 */
export class ContextLoader {
  /**
   * Load a single file
   * @param filePath - Path to the file to load
   * @returns Loaded content with metadata
   */
  async loadFile(filePath: string): Promise<LoadedFile | null> {
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      const stats = await fs.stat(filePath);

      return {
        path: filePath,
        content,
        size: stats.size,
        tokens: Math.ceil(content.length / 4), // Rough estimate
      };
    } catch {
      return null;
    }
  }

  /**
   * Load multiple files
   * @param filePaths - Array of paths to load
   * @returns Array of loaded files (nulls for failed loads)
   */
  async loadFiles(filePaths: string[]): Promise<(LoadedFile | null)[]> {
    return Promise.all(filePaths.map((p) => this.loadFile(p)));
  }

  /**
   * Resolve a relative path from a base context file
   * @param contextPath - Path to the context.ai file
   * @param relativePath - Relative path from the context file
   * @returns Absolute path
   */
  resolvePath(contextPath: string, relativePath: string): string {
    const contextDir = path.dirname(contextPath);
    return path.resolve(contextDir, relativePath);
  }
}

export interface LoadedFile {
  path: string;
  content: string;
  size: number;
  tokens: number;
}
