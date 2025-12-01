import path from 'node:path';
import { bytes, readFileSafe } from '../../utils/filesystem.js';
import type { CheckResult } from '../types.js';

export async function runCheck(
  expected: Map<string, string>,
  repoRoot: string
): Promise<CheckResult> {
  const drift: string[] = [];
  const sizeWarnings: string[] = [];
  for (const [filePath, content] of expected.entries()) {
    const current = await readFileSafe(filePath);
    const isUnchanged = current.trim() === content.trim();
    if (!isUnchanged) {
      drift.push(path.relative(repoRoot, filePath));
    }
    if (bytes(content) > 1024) {
      sizeWarnings.push(path.relative(repoRoot, filePath));
    }
  }
  return { drift, sizeWarnings };
}
