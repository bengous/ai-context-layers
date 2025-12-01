import { statSync as statSyncFs } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fg from 'fast-glob';

export async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await fs.stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

export async function readFileSafe(filePath: string): Promise<string> {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
      return '';
    }
    throw err;
  }
}

export async function writeFileIfNeeded(
  filePath: string,
  content: string,
  options: { force?: boolean; dryRun?: boolean } = {}
): Promise<void> {
  const { force = false, dryRun = false } = options;
  const exists = await pathExists(filePath);
  if (exists && !force) {
    return;
  }
  if (!dryRun) {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, content, 'utf8');
  }
}

export function getCurrentFileDir(importMetaUrl: string): string {
  return path.dirname(fileURLToPath(importMetaUrl));
}

export function getRepoRootSync(): string {
  // Walk up from this file until we find the root package.json (not the .ai one)
  let dir = getCurrentFileDir(import.meta.url);

  // Start from .ai/tools/modules/shared, need to go up to find repo root
  for (let i = 0; i < 8; i++) {
    // Check if this is the repo root by looking for .git directory
    const gitDir = path.join(dir, '.git');
    const packageJson = path.join(dir, 'package.json');
    const aiDir = path.join(dir, '.ai');

    try {
      // Check if .git exists and package.json exists and .ai exists
      // This indicates we're at the repo root
      statSyncFs(gitDir);
      statSyncFs(packageJson);
      statSyncFs(aiDir);
      return dir;
    } catch {
      // Not the repo root, continue up
    }

    // Move up one directory
    const parentDir = path.dirname(dir);
    if (parentDir === dir) {
      // Reached filesystem root, shouldn't happen
      break;
    }
    dir = parentDir;
  }

  // Fallback: assume we're in .ai/tools/modules/shared and go up 4 levels
  return path.resolve(getCurrentFileDir(import.meta.url), '../../../..');
}

export async function listAllAiMdFiles(repoRoot: string): Promise<string[]> {
  const files = await fg(['.ai/context/**/AI.md', '!node_modules/**', '!.git/**'], {
    cwd: repoRoot,
    dot: true,
    onlyFiles: true,
  });
  return files.map((rel) => path.join(repoRoot, rel));
}

export function bytes(content: string): number {
  return Buffer.byteLength(content, 'utf8');
}
