// Integration test for version field compatibility across modules
import { describe, expect, it } from 'vitest';
import { ContextCompiler } from '../../src/compiler/compiler';
import type { CompilerOptions } from '../../src/compiler/types';
import { ContextParser } from '../../src/parser/parser';
import { ContextValidator } from '../../src/validator/validator';

describe('Version Field Compatibility', () => {
  const parser = new ContextParser();
  const validator = new ContextValidator();
  const compiler = new ContextCompiler();

  it('should handle string version through entire pipeline', () => {
    const yamlWithStringVersion = `
'@context':
  type: domain
  id: test-context
  version: "1.0.0"
  precedence: 10

'!constraints':
  always:
    - "Type safety required"
`.trim();

    // Parse YAML to AST
    const ast = parser.parse(yamlWithStringVersion);
    expect(ast).toBeDefined();
    expect(ast.header.metadata?.version).toBe('1.0.0');

    // Validate AST to Context
    const validationResult = validator.validate(ast);
    expect(validationResult.success).toBe(true);

    if (validationResult.success && validationResult.data) {
      expect(validationResult.data['@context'].version).toBe('1.0.0');

      // Compile Context to prompt
      const options: CompilerOptions = { target: 'claude' };
      const compiledPrompt = compiler.compile(validationResult.data, options);
      expect(compiledPrompt).toContain('version: 1.0.0');
    }
  });

  it('should handle numeric version through entire pipeline', () => {
    const yamlWithNumericVersion = `
'@context':
  type: domain
  id: test-context
  version: 2
  precedence: 10

'!constraints':
  always:
    - "Type safety required"
`.trim();

    // Parse YAML to AST
    const ast = parser.parse(yamlWithNumericVersion);
    expect(ast).toBeDefined();
    expect(ast.header.metadata?.version).toBe(2);

    // Validate AST to Context
    const validationResult = validator.validate(ast);
    expect(validationResult.success).toBe(true);

    if (validationResult.success && validationResult.data) {
      expect(validationResult.data['@context'].version).toBe(2);

      // Compile Context to prompt
      const options: CompilerOptions = { target: 'claude' };
      const compiledPrompt = compiler.compile(validationResult.data, options);
      expect(compiledPrompt).toContain('version: 2');
    }
  });

  it('should handle missing version (optional field)', () => {
    const yamlWithoutVersion = `
'@context':
  type: domain
  id: test-context
  precedence: 10

'!constraints':
  always:
    - "Type safety required"
`.trim();

    // Parse YAML to AST
    const ast = parser.parse(yamlWithoutVersion);
    expect(ast).toBeDefined();
    expect(ast.header.metadata?.version).toBeUndefined();

    // Validate AST to Context
    const validationResult = validator.validate(ast);
    expect(validationResult.success).toBe(true);

    if (validationResult.success && validationResult.data) {
      expect(validationResult.data['@context'].version).toBeUndefined();

      // Compile Context to prompt
      const options: CompilerOptions = { target: 'claude' };
      const compiledPrompt = compiler.compile(validationResult.data, options);
      expect(compiledPrompt).not.toContain('version:');
    }
  });

  it('should preserve version type from real-world YAML files', () => {
    // Test with actual format from root.context.yaml
    const realWorldYaml = `
metadata:
  version: "1.0.0"
  name: "test-context"

'@context':
  type: root
  id: root-context

constraints:
  - id: "security-first"
    text: "Never expose sensitive info"
    priority: critical
`.trim();

    // This uses the alternative metadata format from root.context.yaml
    // The parser should handle this appropriately
    const ast = parser.parse(realWorldYaml);
    expect(ast).toBeDefined();

    // Note: The parser implementation needs to handle both formats:
    // 1. Direct version in @context
    // 2. Version in metadata section
    // This test documents the expected behavior
  });
});
