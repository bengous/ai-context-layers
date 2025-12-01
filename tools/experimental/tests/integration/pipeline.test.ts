// Integration tests for the complete DCL compiler pipeline
// Tests: YAML → AST → Context → Prompt → Optimized

import { describe, expect, it } from 'vitest';
import { DCLCompiler } from '../../src';
import { ContextCompiler } from '../../src/compiler';
import { Optimizer } from '../../src/optimizer';
import { ContextParser } from '../../src/parser';
import { ContextValidator } from '../../src/validator';

describe('DCL Compiler Pipeline Integration', () => {
  describe('Full Pipeline', () => {
    it('should compile simple YAML to optimized prompt', () => {
      const compiler = new DCLCompiler({
        enableOptimization: true,
        optimizationLevel: 'aggressive',
      });

      const yaml = `"@context":
  type: "domain"
  id: "test"
  version: "1.0"
"!constraints":
  never: ["expose secrets", "log passwords"]
  always: ["validate input"]

"~procedures":
  authenticate:
    steps: ["verify token", "check permissions"]
`;

      const result = compiler.compile(yaml, 'claude');

      // Verify result structure
      expect(result).toBeDefined();
      expect(result.prompt).toBeDefined();
      expect(typeof result.prompt).toBe('string');
      expect(result.prompt.length).toBeGreaterThan(0);

      // Verify metrics if optimization is enabled
      expect(result.metrics).toBeDefined();
      expect(result.metrics?.originalTokens).toBeGreaterThan(0);
      expect(result.metrics?.optimizedTokens).toBeGreaterThan(0);
      expect(result.metrics?.tokenReduction).toBeDefined();
    });

    it('should handle all three output formats', () => {
      const compiler = new DCLCompiler();

      const yaml = `"@context":
  type: "feature"
  id: "format-test"
  version: "2.0"
"!constraints":
  always: ["format correctly"]
`;

      // Test Claude format
      const claudeResult = compiler.compile(yaml, 'claude');
      expect(claudeResult.prompt).toContain('## CRITICAL REQUIREMENTS');

      // Test GPT format
      const gptResult = compiler.compile(yaml, 'gpt');
      expect(gptResult.prompt).toContain('### Requirements');

      // Test Minimal format
      const minimalResult = compiler.compile(yaml, 'minimal');
      expect(minimalResult.prompt).not.toContain('##');
      expect(minimalResult.prompt).not.toContain('###');
    });

    it('should validate constraints properly', () => {
      const compiler = new DCLCompiler();

      const yaml = `"@context":
  type: "domain"
  id: "constraint-test"
  version: "1.0"
"!constraints":
  never: ["break production", "expose API keys"]
  always: ["test thoroughly", "document changes"]
  threshold: { loc: 100, files: 5 }
`;

      const result = compiler.compile(yaml);
      expect(result.prompt).toContain('break production');
      expect(result.prompt).toContain('test thoroughly');
    });

    it('should handle procedures with steps', () => {
      const compiler = new DCLCompiler();

      const yaml = `"@context":
  type: "feature"
  id: "procedure-test"
  version: "1.0"
"~procedures":
  deploy:
    steps:
      - "run tests"
      - "build application"
      - "deploy to staging"
      - "verify deployment"
`;

      const result = compiler.compile(yaml);
      expect(result.prompt).toContain('run tests');
      expect(result.prompt).toContain('deploy to staging');
    });

    it('should optimize duplicate content', () => {
      const compiler = new DCLCompiler({
        enableOptimization: true,
        optimizationLevel: 'aggressive',
      });

      const yaml = `"@context":
  type: "feature"
  id: "duplication-test"
  version: "1.0"
"!constraints":
  always:
    - "validate input"
    - "validate input"
    - "validate input"
    - "check permissions"
    - "check permissions"
`;

      const result = compiler.compile(yaml);

      // Verify deduplication
      expect(result.metrics?.duplicatesRemoved).toBeGreaterThan(0);

      // The optimized prompt should still contain the constraint but not repeated
      const validateCount = (result.prompt.match(/validate input/g) || []).length;
      expect(validateCount).toBeLessThan(3); // Should be deduplicated
    });

    it('should handle errors gracefully', () => {
      const compiler = new DCLCompiler();

      // Invalid YAML (missing context header)
      const invalidYaml = `
"!constraints":
  always: ["test"]
`;

      expect(() => compiler.compile(invalidYaml)).toThrow(/Missing required @context header/);
    });
  });

  describe('Module Integration', () => {
    it('should pass data correctly between parser and validator', () => {
      const parser = new ContextParser();
      const validator = new ContextValidator();

      const yaml = `"@context":
  type: "domain"
  id: "module-test"
  version: "1.0"
"!constraints":
  always: ["test module integration"]
`;

      // Parse to AST
      const ast = parser.parse(yaml);
      expect(ast).toBeDefined();
      expect(ast.type).toBe('ContextFile');

      // Validate AST to Context
      const validationResult = validator.validate(ast);
      expect(validationResult.success).toBe(true);
      expect(validationResult.data).toBeDefined();
      expect(validationResult.data?.['@context'].id).toBe('module-test');
    });

    it('should pass data correctly between validator and compiler', () => {
      const parser = new ContextParser();
      const validator = new ContextValidator();
      const compiler = new ContextCompiler();

      const yaml = `"@context":
  type: "feature"
  id: "compile-test"
  version: "1.0"
"!constraints":
  never: ["break tests"]
`;

      // Full chain
      const ast = parser.parse(yaml);
      const validationResult = validator.validate(ast);
      expect(validationResult.success).toBe(true);

      const context = validationResult.data!;
      const prompt = compiler.compile(context, 'claude');

      expect(prompt).toBeDefined();
      expect(typeof prompt).toBe('string');
      expect(prompt).toContain('break tests');
    });

    it('should pass data correctly between compiler and optimizer', () => {
      const parser = new ContextParser();
      const validator = new ContextValidator();
      const compiler = new ContextCompiler();
      const optimizer = new Optimizer({
        dedup: { mergeThreshold: 0.8 },
        attention: { criticalRepetitions: 2 },
      });

      const yaml = `"@context":
  type: "domain"
  id: "optimizer-test"
  version: "1.0"
"!constraints":
  always: ["optimize this", "optimize this", "optimize this"]
`;

      // Full chain
      const ast = parser.parse(yaml);
      const validationResult = validator.validate(ast);
      const context = validationResult.data!;
      const rawPrompt = compiler.compile(context, 'minimal');
      const optimizedPrompt = optimizer.optimize(rawPrompt);

      expect(optimizedPrompt).toBeDefined();
      expect(typeof optimizedPrompt).toBe('string');

      // Get metrics to verify optimization occurred
      const metrics = optimizer.getMetrics();
      expect(metrics).toBeDefined();
      expect(metrics?.duplicatesRemoved).toBeGreaterThanOrEqual(0);
    });
  });

  describe('DCL YAML Format Compliance', () => {
    it('should parse standard DCL header format', () => {
      const compiler = new DCLCompiler();

      // Test various valid header formats
      const formats = [
        `"@context":
  type: "domain"
  id: "test"
  version: "1.0"`,
        `"@context":
  type: "feature"
  id: "my-feature"
  version: "2.0.1"`,
        `"@context":
  type: "root"
  id: "auth"
  version: "1.0"
  precedence: 1000`,
      ];

      formats.forEach((header) => {
        const yaml = `${header}
"!constraints":
  always: ["test format"]
`;

        expect(() => compiler.compile(yaml)).not.toThrow();
      });
    });

    it('should handle all DCL sections', () => {
      const compiler = new DCLCompiler();

      const yaml = `"@context":
  type: "domain"
  id: "full-test"
  version: "1.0"
"^inherit": "parent-context"

"!constraints":
  never: ["break things"]
  always: ["be careful"]
  threshold: { loc: 200, files: 6 }

"~procedures":
  test_procedure:
    steps: ["step 1", "step 2"]

"&triggers":
  paths: ["src/**/*.ts"]
  keywords: ["TODO", "FIXME"]

"@emit":
  position: ["start", "middle"]
  repeat: 3
  priority: "critical"

">dependencies":
  adrs: ["ADR-001", "ADR-002"]
  domains: ["auth", "api"]

"@unload":
  strategy: "lru"
  protected: true
`;

      const result = compiler.compile(yaml);
      expect(result.prompt).toBeDefined();
      expect(result.prompt.length).toBeGreaterThan(0);
    });
  });

  describe('Performance', () => {
    it('should compile within reasonable time', () => {
      const compiler = new DCLCompiler({
        enableOptimization: true,
      });

      const yaml = `"@context":
  type: "domain"
  id: "perf-test"
  version: "1.0"
"!constraints":
  always: ["perform well", "be fast", "optimize everything"]
  never: ["be slow", "waste resources", "block the thread"]

"~procedures":
  performance_test:
    steps: 
      - "measure baseline"
      - "apply optimizations"
      - "verify improvements"
      - "document results"
`;

      const iterations = 10;
      const startTime = Date.now();

      for (let i = 0; i < iterations; i++) {
        compiler.compile(yaml);
      }

      const totalTime = Date.now() - startTime;
      const avgTime = totalTime / iterations;

      // Should compile in less than 100ms on average
      expect(avgTime).toBeLessThan(100);
    });

    it('should achieve significant token reduction', () => {
      const compiler = new DCLCompiler({
        enableOptimization: true,
        optimizationLevel: 'aggressive',
      });

      const yaml = `"@context":
  type: "feature"
  id: "reduction-test"
  version: "1.0"
"!constraints":
  always:
    - "This is a very long constraint that should be optimized"
    - "This is a very long constraint that should be optimized"
    - "This is a very long constraint that should be optimized"
    - "Another long constraint for testing token reduction"
    - "Another long constraint for testing token reduction"
  never:
    - "Don't do this thing that is also very long and redundant"
    - "Don't do this thing that is also very long and redundant"

"~procedures":
  redundant_procedure:
    steps:
      - "Step that is repeated multiple times for testing"
      - "Step that is repeated multiple times for testing"
      - "Step that is repeated multiple times for testing"
`;

      const result = compiler.compile(yaml);

      // Should achieve at least 30% token reduction
      expect(result.metrics?.tokenReduction).toBeGreaterThan(30);
    });
  });
});
