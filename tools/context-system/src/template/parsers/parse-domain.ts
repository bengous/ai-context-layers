import YAML from 'yaml';
import type { DomainDocMeta } from '../types.js';

/**
 * Extract YAML frontmatter from markdown content
 * Returns null if no frontmatter found
 */
export function extractFrontmatter(contents: string): Record<string, unknown> | null {
  const match = contents.match(/^---\n([\s\S]*?)\n---/);
  if (match) {
    try {
      return YAML.parse(match[1]);
    } catch {
      return null;
    }
  }
  return null;
}

export function extractYamlListInComment(contents: string, marker = 'globs'): string[] {
  const re = new RegExp(`<!--\\s*${marker}:[\\s\\S]*?-->`, 'm');
  const match = contents.match(re);
  if (!match) {
    return [];
  }
  const inner = match[0]
    .replace(new RegExp(`^<!--\\s*${marker}:`), '')
    .replace(/-->\s*$/, '')
    .trim();
  const parsed = YAML.parse(inner);
  if (Array.isArray(parsed)) {
    return parsed.map(String);
  }
  if (parsed && typeof parsed === 'object') {
    const candidate = (parsed as Record<string, unknown>)[marker];
    if (Array.isArray(candidate)) {
      return (candidate as unknown[]).map(String);
    }
  }
  return [];
}

export function extractDescription(contents: string): string {
  const desc = contents.match(/<!--\s*description:\s*"?([^"\n]+)"?\s*-->/m);
  if (desc) {
    return desc[1].trim().replace(/\s+/g, ' ');
  }
  const purpose = contents.match(/^Purpose:\s*(.+)$/m);
  if (purpose) {
    return purpose[1].trim().replace(/\s+/g, ' ');
  }
  return '';
}

export function validateGlobs(globs: string[]): string[] {
  const errors: string[] = [];
  for (const g of globs) {
    if (typeof g !== 'string') {
      continue; // Skip non-string values
    }
    if (g === '**' || g === '**/' || g === '**/*.md' || g.includes('**/*.md')) {
      errors.push(`Forbidden glob: ${g}`);
    }
    if (g.startsWith('/') || g.startsWith('..')) {
      errors.push(`Glob must be repo-relative and dir-scoped: ${g}`);
    }
  }
  return errors;
}

export function computeShadowing(domainToGlobs: Record<string, string[]>): Map<string, string[]> {
  const domains = Object.keys(domainToGlobs).sort();
  const seen = new Map<string, string>();
  const shadowedBy = new Map<string, string[]>();
  for (const d of domains) {
    for (const g of domainToGlobs[d]) {
      if (seen.has(g)) {
        const owner = seen.get(g);
        if (owner) {
          const list = shadowedBy.get(d) || [];
          list.push(owner);
          shadowedBy.set(d, list);
        }
      } else {
        seen.set(g, d);
      }
    }
  }
  return shadowedBy;
}

export function extractDomainDocMeta(contents: string): DomainDocMeta {
  // Try V5 frontmatter format first
  const frontmatter = extractFrontmatter(contents);

  if (frontmatter) {
    // V5 format with frontmatter
    return {
      description:
        (Array.isArray((frontmatter as Record<string, unknown>).tags)
          ? (frontmatter as { tags: unknown[] }).tags.map(String).join(', ')
          : typeof (frontmatter as Record<string, unknown>).description === 'string'
            ? (frontmatter as { description: string }).description
            : '') || '',
      globs: Array.isArray((frontmatter as Record<string, unknown>).globs)
        ? (frontmatter as { globs: unknown[] }).globs.map(String)
        : [],
      tags: Array.isArray((frontmatter as Record<string, unknown>).tags)
        ? (frontmatter as { tags: unknown[] }).tags.map(String)
        : [],
      load: ((): 'AUTO' | 'DEFER' | 'STOP' => {
        const val = (frontmatter as Record<string, unknown>).load;
        return val === 'AUTO' || val === 'STOP' || val === 'DEFER' ? val : 'DEFER';
      })(),
    };
  }

  // Fall back to old HTML comment format
  return {
    description: extractDescription(contents),
    globs: extractYamlListInComment(contents, 'globs'),
    tags: [],
    load: 'DEFER',
  };
}
