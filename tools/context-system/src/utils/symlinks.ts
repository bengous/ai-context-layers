import fs from 'node:fs/promises';
import path from 'node:path';

export async function ensureClaudeSymlink(repoRoot: string): Promise<void> {
  const target = path.join(repoRoot, '.ai/context/L0.md');
  const link = path.join(repoRoot, 'CLAUDE.md');
  try {
    const stat = await fs.lstat(link).catch(() => null);
    if (stat?.isSymbolicLink()) {
      const pointsTo = await fs.readlink(link).catch(() => '');
      if (
        pointsTo === '.ai/context/L0.md' ||
        pointsTo === 'AI.md' ||
        path.resolve(repoRoot, pointsTo) === target
      ) {
        return;
      }
      await fs.unlink(link);
    } else if (stat) {
      await fs.unlink(link);
    }
    await fs.symlink('.ai/context/L0.md', link);
  } catch (_err: unknown) {}
}

export async function ensureSiblingClaudeSymlink(
  dirPath: string,
  opts: { force?: boolean; dryRun?: boolean } = {}
): Promise<void> {
  const { force = false, dryRun = false } = opts;
  const link = path.join(dirPath, 'CLAUDE.md');
  const targetRel = './AI.md'; // Keep AI.md for sibling symlinks (they point to their own AI.md files)
  try {
    const stat = await fs.lstat(link).catch(() => null);
    if (stat?.isSymbolicLink()) {
      return;
    }
    if (stat) {
      if (!force) {
        return;
      }
      const ts = new Date()
        .toISOString()
        .replace(/[-:T.Z]/g, '')
        .slice(0, 15);
      const backup = `${link}.bak-${ts}`;
      if (!dryRun) {
        await fs.rename(link, backup);
      }
    }
    if (!dryRun) {
      await fs.symlink(targetRel, link);
    }
  } catch (_err: unknown) {}
}
