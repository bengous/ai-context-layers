import type { ContextAIFile } from '../types.js';

/**
 * Context validation - separate from loading
 */

export function validateStructure(obj: unknown): obj is ContextAIFile {
  const value = obj as Record<string, unknown> | null | undefined;
  return (
    !!value &&
    typeof value.domain === 'string' &&
    typeof value.description === 'string' &&
    Array.isArray(value.load_if) &&
    !!value.pathways &&
    Array.isArray((value as { pathways: { immediate?: unknown } }).pathways.immediate)
  );
}

export function validateFrontmatter(content: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!content.includes('tags:')) {
    errors.push('Missing tags in frontmatter');
  }

  if (!content.match(/load:\s*(AUTO|DEFER|STOP)/)) {
    errors.push('Missing or invalid load condition (must be AUTO, DEFER, or STOP)');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function validatePatterns(patterns: string[]): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  for (const pattern of patterns) {
    if (
      pattern.includes('**') &&
      pattern.includes('*') &&
      pattern.indexOf('**') > pattern.indexOf('*')
    ) {
      errors.push(`Invalid glob pattern: ${pattern}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
