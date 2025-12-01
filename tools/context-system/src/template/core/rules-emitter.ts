import YAML from 'yaml';
import type { RuleFrontMatter } from '../types.js';

export function ruleFrontMatter(globs: string[], description: string): string {
  const doc: RuleFrontMatter = {
    description: description || 'Domain rule',
    alwaysApply: false,
  };
  if (globs?.length) {
    doc.globs = globs;
  }
  let yaml = YAML.stringify(doc, { lineWidth: 0 });
  if (!yaml.endsWith('\n')) {
    yaml += '\n';
  }
  return `---\n${yaml}---\n\n`;
}

export function includeOnlyBodyForDomain(rel: string): string {
  // Include-only body pointing to L1 context AI.md
  return `@.ai/L1/${rel}/AI.md\n`;
}
