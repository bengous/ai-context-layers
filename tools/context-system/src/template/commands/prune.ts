import fs from 'node:fs/promises';
import path from 'node:path';
import fg from 'fast-glob';
import type { PrunePlan } from '../types.js';

export async function runPrune(
  repoRoot: string,
  expectedPaths: Set<string>,
  opts: { dryRun?: boolean } = {}
): Promise<PrunePlan> {
  const { dryRun = false } = opts;
  const existing = await fg(['.cursor/rules/domains-*.rule.mdc'], {
    cwd: repoRoot,
    onlyFiles: true,
  });
  const pruned: string[] = [];
  for (const rel of existing) {
    const full = path.join(repoRoot, rel);
    if (!expectedPaths.has(rel)) {
      if (!dryRun) {
        await fs.unlink(full).catch(() => {});
      }
      pruned.push(rel);
    }
  }
  return { pruned };
}
