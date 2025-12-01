import path from 'node:path';
import fg from 'fast-glob';
import type { DomainEntry } from '../types.js';

export async function listAllDomainEntries(repoRoot: string): Promise<DomainEntry[]> {
  const domainDocPaths = await fg(
    [
      '.ai/context/L1/**/AI.md',
      '!.ai/context/L1/_template/AI.md',
      '!.ai/context/L1/**/_template/AI.md',
    ],
    {
      cwd: repoRoot,
      dot: true,
      onlyFiles: true,
    }
  );
  return domainDocPaths
    .map((p) => {
      const rel = p.replace(/^\.ai\/context\/L1\//, '').replace(/\/AI\.md$/, '');
      const ruleKey = rel.replace(/\//g, '-');
      return { rel, ruleKey, path: path.join(repoRoot, p) } as DomainEntry;
    })
    .sort((a, b) => a.ruleKey.localeCompare(b.ruleKey));
}
