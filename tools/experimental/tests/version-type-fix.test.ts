// Test to verify version field accepts both string and number types
import { describe, expect, it } from 'vitest';
import { ContextHeaderSchema } from '../src/types';

describe('Version Type Fix', () => {
  it('should accept numeric version', () => {
    const numericVersion = {
      type: 'domain' as const,
      id: 'test-context',
      version: 1,
      precedence: 10,
    };

    const result = ContextHeaderSchema.safeParse(numericVersion);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.version).toBe(1);
    }
  });

  it('should accept string version', () => {
    const stringVersion = {
      type: 'domain' as const,
      id: 'test-context',
      version: '1.0.0',
      precedence: 10,
    };

    const result = ContextHeaderSchema.safeParse(stringVersion);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.version).toBe('1.0.0');
    }
  });

  it('should accept missing version (optional)', () => {
    const noVersion = {
      type: 'domain' as const,
      id: 'test-context',
      precedence: 10,
    };

    const result = ContextHeaderSchema.safeParse(noVersion);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.version).toBeUndefined();
    }
  });

  it('should reject invalid version types', () => {
    const invalidVersion = {
      type: 'domain' as const,
      id: 'test-context',
      version: { major: 1, minor: 0, patch: 0 }, // Invalid object type
      precedence: 10,
    };

    const result = ContextHeaderSchema.safeParse(invalidVersion);
    expect(result.success).toBe(false);
  });
});
