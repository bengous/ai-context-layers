import { glob } from 'glob';

/**
 * Simple context file finder - like glob for context.ai files
 */
export class ContextFinder {
  private readonly projectRoot: string;

  constructor(projectRoot?: string) {
    this.projectRoot = projectRoot || process.cwd();
  }

  /**
   * Find context.ai files matching a pattern
   * @param pattern - Glob pattern to match
   * @returns Array of absolute paths to matching context.ai files
   */
  async find(pattern = '**/context.ai'): Promise<string[]> {
    // Search from project root - context.ai files are throughout the codebase!
    const searchPath = this.projectRoot;

    try {
      const files = await glob(pattern, {
        cwd: searchPath,
        absolute: true,
        ignore: ['**/node_modules/**', '**/dist/**', '**/.next/**', '**/build/**'],
      });

      // Filter to only context.ai files
      return files.filter((f) => f.endsWith('context.ai'));
    } catch {
      return [];
    }
  }

  /**
   * List all context.ai files in the project
   * @returns Array of absolute paths to all context.ai files
   */
  async list(): Promise<string[]> {
    return this.find('**/context.ai');
  }
}
