import * as fs from 'node:fs/promises';
import * as yaml from 'js-yaml';
import type { ContextAIFile } from '../types.js';

/**
 * Simple reader for context files and documentation
 */
export class ContextReader {
  /**
   * Read raw content of any file
   * @param path - Path to the file
   * @returns File content as string, or null if file doesn't exist
   */
  async read(path: string): Promise<string | null> {
    try {
      return await fs.readFile(path, 'utf-8');
    } catch {
      return null;
    }
  }

  /**
   * Parse a context.ai file into structured data
   * @param path - Path to the context.ai file
   * @returns Parsed context structure, or null if invalid
   */
  async parseContext(path: string): Promise<ContextAIFile | null> {
    try {
      const content = await this.read(path);
      if (!content) {
        return null;
      }

      const parsed = yaml.load(content);

      // Basic structure validation with type narrowing
      if (!parsed || typeof parsed !== 'object' || parsed === null) {
        return null;
      }

      const obj = parsed as Record<string, unknown>;

      if (
        typeof obj.domain !== 'string' ||
        typeof obj.description !== 'string' ||
        !Array.isArray(obj.load_if) ||
        !obj.pathways
      ) {
        return null;
      }

      return obj as unknown as ContextAIFile;
    } catch {
      return null;
    }
  }
}
