#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import fg from 'fast-glob';

import { getRepoRootSync } from '../../utils/filesystem.js';
import {
  extractDescription,
  extractFrontmatter,
  extractYamlListInComment,
  validateGlobs,
} from '../parsers/parse-domain.js';
import { parseGuardrailsFromRootAI } from '../parsers/parse-guardrails.js';

export async function mainValidate(): Promise<void> {
  const repo = getRepoRootSync();
  const warnings: string[] = [];

  const rootAi = await fs
    .readFile(path.join(repo, '.ai', 'context', 'L0.md'), 'utf8')
    .catch(() => '');
  try {
    parseGuardrailsFromRootAI(rootAi);
  } catch (err: unknown) {
    const msg: string = err instanceof Error ? err.message : '';
    if (msg.includes('missing key')) {
      const key = msg.split('missing key:').pop()?.trim();
      warnings.push(`[root] guardrails missing key: ${key || 'unknown'}`);
    } else {
      warnings.push('[root] Missing <!-- ai-guardrails ... --> in .ai/context/L0.md');
    }
  }

  const l1Files = await fg('.ai/context/L1/**/AI.md', { cwd: repo, dot: true, onlyFiles: true });
  for (const rel of l1Files) {
    const full = path.join(repo, rel);
    const contents = await fs.readFile(full, 'utf8');

    // Check for V5 frontmatter format first
    const frontmatter = extractFrontmatter(contents);

    if (frontmatter) {
      // V5 format validation
      const tags = frontmatter.tags as string[] | undefined;
      if (!tags || tags.length === 0) {
        warnings.push(`[L1] ${rel} missing tags in frontmatter`);
      }

      const globs = frontmatter.globs as string[] | undefined;
      if (!globs || globs.length === 0) {
        warnings.push(`[L1] ${rel} missing globs in frontmatter`);
      } else {
        const globErrors = validateGlobs(globs);
        for (const ge of globErrors) {
          const g = ge.replace(/^.*?:\s*/, '');
          warnings.push(`[L1] ${rel} forbidden glob: ${g}`);
        }
      }

      const load = frontmatter.load as string | undefined;
      if (!load || !['AUTO', 'DEFER', 'STOP'].includes(load)) {
        warnings.push(
          `[L1] ${rel} missing or invalid load condition (must be AUTO, DEFER, or STOP)`
        );
      }
    } else {
      // Old format validation
      if (!extractDescription(contents)) {
        warnings.push(
          `[L1] ${rel} missing single-line description (<!-- description: ... --> or Purpose:)`
        );
      }

      const globs = extractYamlListInComment(contents, 'globs');
      if (!globs || globs.length === 0) {
        warnings.push(`[L1] ${rel} missing or empty <!-- globs: ... -->`);
      } else {
        const globErrors = validateGlobs(globs);
        for (const ge of globErrors) {
          const g = ge.replace(/^.*?:\s*/, '');
          warnings.push(`[L1] ${rel} forbidden glob: ${g}`);
        }
      }
    }
  }

  if (warnings.length) {
    // Check if we're in a CI/hook context (non-interactive) or if verbose flag is set
    const isVerbose = process.argv.includes('--verbose') || process.argv.includes('-v');
    const isCi = process.env.CI === 'true' || process.env.LEFTHOOK === '1';

    if (isVerbose || (!isCi && process.stdout.isTTY)) {
    } else {
      // Show condensed summary in CI/hooks
      const warningTypes = new Map<string, number>();
      warnings.forEach((warning) => {
        if (warning.includes('missing tags')) {
          warningTypes.set('missing tags', (warningTypes.get('missing tags') || 0) + 1);
        }
        if (warning.includes('load condition')) {
          warningTypes.set(
            'invalid load condition',
            (warningTypes.get('invalid load condition') || 0) + 1
          );
        }
        if (warning.includes('missing single-line description')) {
          warningTypes.set(
            'missing description',
            (warningTypes.get('missing description') || 0) + 1
          );
        }
        if (warning.includes('missing or empty <!-- globs')) {
          warningTypes.set('missing globs', (warningTypes.get('missing globs') || 0) + 1);
        }
        if (warning.includes('forbidden glob')) {
          warningTypes.set('forbidden globs', (warningTypes.get('forbidden globs') || 0) + 1);
        }
      });

      const _summary = Array.from(warningTypes.entries())
        .map(([type, count]) => `${count} ${type}`)
        .join(', ');
    }
  } else {
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  mainValidate().catch((_err) => {
    process.exit(1);
  });
}
