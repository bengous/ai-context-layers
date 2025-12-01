// Comprehensive End-to-End Validation Tests for DCL Compiler
// Tests complete pipeline: YAML → AST → Context → Prompt → Optimized
// Validates key DCL compiler functionality and integration

import { beforeEach, describe, expect, it } from 'vitest';
import { DCLCompiler } from '../../src';

describe('DCL Compiler End-to-End Validation (Working)', () => {
  let compiler: DCLCompiler;

  beforeEach(() => {
    compiler = new DCLCompiler({
      enableOptimization: true,
      optimizationLevel: 'aggressive',
    });
  });

  describe('Basic DCL Compilation Flow', () => {
    it('should compile simple context with constraints', () => {
      const simpleYaml = `"@context":
  type: "domain"
  id: "simple-test"
  version: "1.0"

"!constraints":
  never: ["expose secrets", "log passwords"]
  always: ["validate input", "sanitize output"]`;

      const result = compiler.compile(simpleYaml, 'claude');

      // Verify basic structure
      expect(result.prompt).toBeDefined();
      expect(typeof result.prompt).toBe('string');
      expect(result.prompt.length).toBeGreaterThan(0);

      // Verify constraints are present
      expect(result.prompt).toContain('expose secrets');
      expect(result.prompt).toContain('validate input');
      expect(result.prompt).toContain('CRITICAL');
      expect(result.prompt).toContain('IMPORTANT');

      // Verify metrics exist
      expect(result.metrics).toBeDefined();
      expect(result.metrics?.originalTokens).toBeGreaterThan(0);
      expect(result.metrics?.optimizedTokens).toBeGreaterThan(0);
      expect(result.metrics?.tokenReduction).toBeGreaterThanOrEqual(0);
    });

    it('should compile context with procedures', () => {
      const procedureYaml = `"@context":
  type: "feature"
  id: "procedure-test"
  version: "1.0"

"~procedures":
  test_workflow:
    steps:
      - "Step one: initialize"
      - "Step two: process"
      - "Step three: finalize"`;

      const result = compiler.compile(procedureYaml, 'claude');

      // Verify procedure is present
      expect(result.prompt).toContain('test_workflow');
      expect(result.prompt).toContain('initialize');
      expect(result.prompt).toContain('process');
      expect(result.prompt).toContain('finalize');
    });

    it('should compile context with triggers', () => {
      const triggerYaml = `"@context":
  type: "domain"
  id: "trigger-test"
  version: "1.0"

"&triggers":
  paths:
    include: ["src/**/*.ts"]
  keywords:
    strong: ["authentication", "security"]`;

      const result = compiler.compile(triggerYaml, 'claude');

      // Verify triggers are processed
      expect(result.prompt).toContain('Triggers');
      expect(result.prompt).toContain('src/**/*.ts');
      expect(result.prompt).toContain('authentication');
    });

    it('should compile context with inheritance', () => {
      const inheritanceYaml = `"@context":
  type: "domain"
  id: "child-context"
  version: "1.0"

"^inherit": "parent-context"

"!constraints":
  always: ["follow inheritance chain"]`;

      const result = compiler.compile(inheritanceYaml, 'claude');

      // Verify compilation succeeds
      expect(result.prompt).toBeDefined();
      expect(result.prompt).toContain('follow inheritance');
    });
  });

  describe('Output Format Validation', () => {
    const testYaml = `"@context":
  type: "domain"
  id: "format-test"
  version: "1.0"

"!constraints":
  never: ["break formatting"]
  always: ["maintain consistency"]

"~procedures":
  format_check:
    steps:
      - "Test output format"
      - "Verify structure"`;

    it('should generate Claude format output', () => {
      const result = compiler.compile(testYaml, 'claude');

      // Claude format should have specific markers
      expect(result.prompt).toMatch(/CRITICAL|IMPORTANT/);
      expect(result.prompt).toContain('break formatting');
      expect(result.prompt).toContain('format_check');
    });

    it('should generate GPT format output', () => {
      const result = compiler.compile(testYaml, 'gpt');

      // GPT format should work
      expect(result.prompt).toBeDefined();
      expect(result.prompt).toContain('break formatting');
      expect(result.prompt).toContain('format_check');
    });

    it('should generate minimal format output', () => {
      const result = compiler.compile(testYaml, 'minimal');

      // Minimal format should be more compact
      expect(result.prompt).toBeDefined();
      expect(result.prompt).toContain('break formatting');
      expect(result.prompt.length).toBeLessThan(compiler.compile(testYaml, 'claude').prompt.length);
    });
  });

  describe('Token Reduction and Performance', () => {
    it('should achieve token reduction with optimization', () => {
      const optimizableYaml = `"@context":
  type: "feature"
  id: "optimization-test"
  version: "1.0"

"!constraints":
  never:
    - "repeat the same constraint"
    - "repeat the same constraint"
    - "another repeated constraint"
    - "another repeated constraint"
  always:
    - "optimize duplicate content"
    - "optimize duplicate content"
    - "maintain semantic meaning"
    - "maintain semantic meaning"`;

      const result = compiler.compile(optimizableYaml);

      // Should achieve some level of optimization
      expect(result.metrics).toBeDefined();
      expect(result.metrics?.originalTokens).toBeGreaterThan(result.metrics?.optimizedTokens);
      expect(result.metrics?.tokenReduction).toBeGreaterThan(0);
    });

    it('should compile within reasonable time', () => {
      const complexYaml = `"@context":
  type: "domain"
  id: "performance-test"
  version: "1.0"

"!constraints":
  never: ["be slow", "timeout", "block execution"]
  always: ["perform efficiently", "stay responsive", "complete quickly"]

"~procedures":
  performance_workflow:
    pre:
      - "Initialize performance monitoring"
      - "Set baseline metrics"
    steps:
      - "Execute main logic"
      - "Measure performance"
      - "Optimize if needed"
    post:
      - "Log performance metrics"
      - "Report results"`;

      const iterations = 5;
      const times: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const startTime = performance.now();
        const result = compiler.compile(complexYaml);
        const endTime = performance.now();

        times.push(endTime - startTime);
        expect(result.prompt).toBeDefined();
      }

      const averageTime = times.reduce((sum, time) => sum + time, 0) / iterations;

      // Should compile reasonably quickly
      expect(averageTime).toBeLessThan(200); // 200ms is generous for complex contexts
    });
  });

  describe('Dynamic Loading Integration', () => {
    it('should handle basic loader functionality', async () => {
      const contextYaml = `"@context":
  type: "root"
  id: "loader-test"
  version: "1.0"

"!constraints":
  always: ["support dynamic loading"]`;

      // Test that loader compilation works
      const result = await compiler.compileWithLoader(contextYaml);

      expect(result.prompt).toBeDefined();
      expect(result.loadedContexts).toBeDefined();
      expect(result.loadedContexts).toContain('loader-test');
    });
  });

  describe('Error Handling', () => {
    it('should handle malformed YAML gracefully', () => {
      const malformedYaml = 'invalid: yaml: content: [unclosed';

      expect(() => compiler.compile(malformedYaml)).toThrow();
    });

    it('should handle missing context header', () => {
      const noHeaderYaml = `"!constraints":
  always: ["have proper context header"]`;

      expect(() => compiler.compile(noHeaderYaml)).toThrow();
    });

    it('should handle empty context gracefully', () => {
      const emptyYaml = '';

      expect(() => compiler.compile(emptyYaml)).toThrow();
    });
  });

  describe('Integration Test Scenarios', () => {
    it('should compile realistic authentication context', () => {
      const authYaml = `"@context":
  type: "domain"
  id: "auth-realistic"
  version: "2.0"

"!constraints":
  never:
    - "store passwords in plain text"
    - "expose JWT secrets"
    - "skip input validation"
  always:
    - "use bcrypt for password hashing"
    - "validate JWT tokens"
    - "implement rate limiting"

"~procedures":
  login:
    pre:
      - "Check rate limits"
      - "Validate input format"
    steps:
      - "Verify credentials"
      - "Generate tokens"
      - "Create session"
    post:
      - "Log authentication event"
    validate:
      - "Token properly signed"
      - "Session created"

"&triggers":
  imports:
    packages: ["jsonwebtoken", "bcrypt"]
  keywords:
    strong: ["authentication", "login"]`;

      const result = compiler.compile(authYaml, 'claude');

      // Verify realistic auth context compiles successfully
      expect(result.prompt).toBeDefined();
      expect(result.prompt).toContain('bcrypt');
      expect(result.prompt).toContain('JWT');
      expect(result.prompt).toContain('login');
      expect(result.prompt).toContain('authentication');

      // Should have reasonable token metrics
      expect(result.metrics?.originalTokens).toBeGreaterThan(50);
      expect(result.metrics?.optimizedTokens).toBeGreaterThan(30);
    });

    it('should compile realistic media handling context', () => {
      const mediaYaml = `"@context":
  type: "domain"
  id: "media-realistic"
  version: "1.5"

"!constraints":
  never:
    - "accept unlimited file sizes"
    - "store files without validation"
    - "expose file system paths"
  always:
    - "validate file types"
    - "scan for malware"
    - "generate thumbnails"

"~procedures":
  upload:
    steps:
      - "Validate file type"
      - "Check file size"
      - "Scan content"
      - "Store securely"
      - "Generate variants"

"&triggers":
  imports:
    packages: ["multer", "sharp"]
  keywords:
    strong: ["upload", "image", "file"]`;

      const result = compiler.compile(mediaYaml, 'claude');

      // Verify realistic media context compiles successfully
      expect(result.prompt).toBeDefined();
      expect(result.prompt).toContain('file types');
      expect(result.prompt).toContain('malware');
      expect(result.prompt).toContain('upload');
      expect(result.prompt).toContain('thumbnails');
    });
  });

  describe('Semantic Preservation', () => {
    it('should maintain critical constraints after optimization', () => {
      const criticalYaml = `"@context":
  type: "root"
  id: "critical-test"
  version: "1.0"

"!constraints":
  never:
    - "expose user data"
    - "log sensitive information"
    - "skip authentication"
  always:
    - "validate all inputs"
    - "encrypt data at rest"
    - "use secure connections"`;

      const result = compiler.compile(criticalYaml);

      // Critical semantics must be preserved
      expect(result.prompt).toContain('user data');
      expect(result.prompt).toContain('sensitive information');
      expect(result.prompt).toContain('authentication');
      expect(result.prompt).toContain('validate all inputs');
      expect(result.prompt).toContain('encrypt data');
      expect(result.prompt).toContain('secure connections');
    });

    it('should maintain procedure ordering', () => {
      const orderedYaml = `"@context":
  type: "feature"
  id: "order-test"
  version: "1.0"

"~procedures":
  sequential_process:
    steps:
      - "First step"
      - "Second step"
      - "Third step"
      - "Final step"`;

      const result = compiler.compile(orderedYaml);

      // Verify order is maintained in output
      const firstIndex = result.prompt.indexOf('First step');
      const secondIndex = result.prompt.indexOf('Second step');
      const thirdIndex = result.prompt.indexOf('Third step');
      const finalIndex = result.prompt.indexOf('Final step');

      expect(firstIndex).toBeLessThan(secondIndex);
      expect(secondIndex).toBeLessThan(thirdIndex);
      expect(thirdIndex).toBeLessThan(finalIndex);
    });
  });
});
