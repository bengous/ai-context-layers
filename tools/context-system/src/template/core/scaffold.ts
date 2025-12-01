import fs from 'node:fs/promises';
import path from 'node:path';

export async function scaffoldDomain(
  repoRoot: string,
  name: string,
  opts: { force?: boolean; dryRun?: boolean } = {}
): Promise<void> {
  const { force = false, dryRun = false } = opts;
  const destDir = path.join(repoRoot, '.ai', 'L1', name);
  const destFile = path.join(destDir, 'AI.md');
  const exists = await fs
    .stat(destFile)
    .then(() => true)
    .catch(() => false);
  if (exists && !force) {
    return;
  }
  if (!dryRun) {
    await fs.mkdir(destDir, { recursive: true });
    const templatePath = path.join(repoRoot, '.ai', 'L1', 'TEMPLATE.md');
    let tpl = await fs.readFile(templatePath, 'utf8');
    tpl = tpl.replaceAll('{{domain}}', name);
    await fs.writeFile(destFile, tpl, 'utf8');
  }
}
