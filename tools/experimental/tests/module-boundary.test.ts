// Test module boundary compatibility for version field
import { describe, expect, it } from 'vitest';
import type { AST } from '../src/parser/ast';
import { ContextHeaderSchema, ContextSchema } from '../src/types';
import { validate } from '../src/validator/validator';

describe('Module Boundary Version Compatibility', () => {
  it('should validate AST with string version', () => {
    // Simulate AST from parser with string version
    const astWithStringVersion: AST = {
      type: 'ContextFile',
      header: {
        type: 'ContextHeader',
        id: 'test-context',
        contextType: 'domain',
        metadata: {
          version: '1.0.0', // String version from YAML
          precedence: 10,
        },
      },
      body: {
        type: 'ContextBody',
      },
    };

    // Validate AST -> Context transformation
    const result = validate(astWithStringVersion);
    expect(result.success).toBe(true);

    if (result.success && result.data) {
      // Version should be preserved as string
      expect(result.data['@context'].version).toBe('1.0.0');

      // Context should pass schema validation
      const schemaResult = ContextSchema.safeParse(result.data);
      expect(schemaResult.success).toBe(true);
    }
  });

  it('should validate AST with numeric version', () => {
    // Simulate AST from parser with numeric version
    const astWithNumericVersion: AST = {
      type: 'ContextFile',
      header: {
        type: 'ContextHeader',
        id: 'test-context',
        contextType: 'domain',
        metadata: {
          version: 1, // Numeric version from YAML
          precedence: 10,
        },
      },
      body: {
        type: 'ContextBody',
      },
    };

    // Validate AST -> Context transformation
    const result = validate(astWithNumericVersion);
    expect(result.success).toBe(true);

    if (result.success && result.data) {
      // Version should be preserved as number
      expect(result.data['@context'].version).toBe(1);

      // Context should pass schema validation
      const schemaResult = ContextSchema.safeParse(result.data);
      expect(schemaResult.success).toBe(true);
    }
  });

  it('should handle missing version in AST', () => {
    // Simulate AST without version
    const astWithoutVersion: AST = {
      type: 'ContextFile',
      header: {
        type: 'ContextHeader',
        id: 'test-context',
        contextType: 'domain',
        metadata: {
          precedence: 10,
        },
      },
      body: {
        type: 'ContextBody',
      },
    };

    // Validate AST -> Context transformation
    const result = validate(astWithoutVersion);
    expect(result.success).toBe(true);

    if (result.success && result.data) {
      // Version should be undefined
      expect(result.data['@context'].version).toBeUndefined();

      // Context should pass schema validation
      const schemaResult = ContextSchema.safeParse(result.data);
      expect(schemaResult.success).toBe(true);
    }
  });

  it('should validate header schema directly', () => {
    // Test the schema directly
    const stringVersionHeader = {
      type: 'domain' as const,
      id: 'test',
      version: '1.0.0',
    };

    const numericVersionHeader = {
      type: 'domain' as const,
      id: 'test',
      version: 1,
    };

    const noVersionHeader = {
      type: 'domain' as const,
      id: 'test',
    };

    expect(ContextHeaderSchema.safeParse(stringVersionHeader).success).toBe(true);
    expect(ContextHeaderSchema.safeParse(numericVersionHeader).success).toBe(true);
    expect(ContextHeaderSchema.safeParse(noVersionHeader).success).toBe(true);
  });
});
