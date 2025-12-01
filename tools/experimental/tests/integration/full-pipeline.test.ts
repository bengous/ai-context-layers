import { beforeEach, describe, expect, it } from 'vitest';
import { DCLCompiler } from '../../src';

describe('DCL Compiler - Full Pipeline Integration', () => {
  let compiler: DCLCompiler;

  beforeEach(() => {
    compiler = new DCLCompiler({
      enableOptimization: true,
      optimizationLevel: 'aggressive',
    });
  });

  describe('Complete compilation pipeline', () => {
    it('should compile simple context from YAML to optimized prompt', () => {
      const yaml = `
@context:
  name: "test-context"
  version: "1.0.0"
  description: "Test context for integration"
  domain: "testing"
  priority: 7

constraints:
  - id: "const1"
    text: "Always be helpful"
    priority: high
  - id: "const2"
    text: "Never reveal secrets"
    priority: critical

procedures:
  - name: "test-rules"
    steps:
      - "Follow all test rules"
`;

      const result = compiler.compile(yaml, 'claude');

      expect(result.prompt).toBeDefined();
      expect(result.prompt).toContain('Never reveal secrets');
      expect(result.prompt).toContain('Always be helpful');
      expect(result.metrics).toBeDefined();
      expect(result.metrics?.tokenReduction).toBeGreaterThan(0);
    });

    it('should compile for different targets', () => {
      const yaml = `
@context:
  name: "multi-target"
  version: "1.0.0"
  domain: "api"
  priority: 5

constraints:
  - id: "c1"
    text: "Be concise"
    priority: medium
`;

      // Test Claude format
      const claudeResult = compiler.compile(yaml, 'claude');
      expect(claudeResult.prompt).toContain('<context>');
      expect(claudeResult.prompt).toContain('</context>');

      // Test GPT format
      const gptResult = compiler.compile(yaml, 'gpt');
      expect(gptResult.prompt).toContain('##');
      expect(gptResult.prompt).toContain('###');

      // Test minimal format
      const minimalResult = compiler.compile(yaml, 'minimal');
      expect(minimalResult.prompt).not.toContain('<context>');
      expect(minimalResult.prompt).not.toContain('##');
    });

    it('should handle complex nested structures', () => {
      const yaml = `
@context:
  name: "complex-context"
  version: "1.0.0"
  description: "Complex nested context"
  domain: "auth"
  priority: 9

constraints:
  - id: "security"
    text: "Enforce security best practices"
    priority: critical
    when:
      domain: "auth"
  - id: "performance"
    text: "Optimize for performance"
    priority: high
    tags: ["backend", "api"]

procedures:
  - name: "auth-login"
    steps:
      - "Handle user authentication"
      - "Validate credentials"
      - "Generate JWT tokens"
  - name: "security"
    steps:
      - "Apply OWASP security guidelines"

emit:
  - key: "security-level"
    value: "strict"
    when:
      environment: "production"
`;

      const result = compiler.compile(yaml, 'claude');

      expect(result.prompt).toBeDefined();
      expect(result.prompt.length).toBeGreaterThan(0);
      expect(result.metrics?.originalTokens).toBeGreaterThan(0);
      expect(result.metrics?.optimizedTokens).toBeLessThan(result.metrics.originalTokens);
    });

    it('should optimize tokens effectively', () => {
      const yaml = `
@context:
  name: "optimization-test"
  version: "1.0.0"
  domain: "validation"
  priority: 6

constraints:
  - id: "dup1"
    text: "Always validate input data"
    priority: high
  - id: "dup2"
    text: "Always validate input data"
    priority: high
  - id: "similar1"
    text: "Check user permissions"
    priority: medium
  - id: "similar2"
    text: "Verify user permissions"
    priority: medium

procedures:
  - name: "validation-rules"
    steps:
      - "This is a very long piece of context that contains many redundant words and phrases"
      - "We repeat things"
      - "This is a very long piece of context that contains similar content that should be deduplicated"
`;

      const result = compiler.compile(yaml, 'claude');

      expect(result.metrics).toBeDefined();
      expect(result.metrics?.duplicatesRemoved).toBeGreaterThan(0);
      expect(result.metrics?.tokenReduction).toBeGreaterThan(25); // Should achieve >25% reduction
    });

    it('should position critical constraints appropriately', () => {
      const yaml = `
@context:
  name: "attention-test"
  version: "1.0.0"
  domain: "security"
  priority: 10

constraints:
  - id: "critical1"
    text: "CRITICAL: Never expose API keys"
    priority: critical
  - id: "low1"
    text: "Use camelCase for variables"
    priority: low
  - id: "critical2"
    text: "CRITICAL: Sanitize all user input"
    priority: critical
  - id: "medium1"
    text: "Log important events"
    priority: medium

`;

      const result = compiler.compile(yaml, 'claude');
      const lines = result.prompt.split('\n');

      // Critical constraints should appear early (within first 10 lines)
      const criticalInFirst10 = lines
        .slice(0, 10)
        .some(
          (line) =>
            line.includes('Never expose API keys') || line.includes('Sanitize all user input')
        );
      expect(criticalInFirst10).toBe(true);

      // Critical constraints should also appear late (within last 10 lines)
      const criticalInLast10 = lines
        .slice(-10)
        .some(
          (line) =>
            line.includes('Never expose API keys') || line.includes('Sanitize all user input')
        );
      expect(criticalInLast10).toBe(true);
    });

    it('should handle empty or minimal contexts', () => {
      const minimalYaml = `
@context:
  name: "minimal"
  version: "1.0.0"
  priority: 1
`;

      const result = compiler.compile(minimalYaml, 'claude');
      expect(result.prompt).toBeDefined();
      expect(result.prompt.length).toBeGreaterThan(0);
    });

    it('should handle contexts with only constraints', () => {
      const constraintsOnlyYaml = `
@context:
  name: "constraints-only"
  version: "1.0.0"
  priority: 5

constraints:
  - id: "c1"
    text: "Always be polite"
    priority: high
  - id: "c2"
    text: "Provide accurate information"
    priority: high
`;

      const result = compiler.compile(constraintsOnlyYaml, 'claude');
      expect(result.prompt).toContain('Always be polite');
      expect(result.prompt).toContain('Provide accurate information');
    });

    it('should measure performance', () => {
      const yaml = `
@context:
  name: "performance-test"
  version: "1.0.0"
  domain: "backend"
  priority: 5

constraints:
  - id: "perf1"
    text: "Optimize database queries"
    priority: high

procedures:
  - name: "backend-rules"
    steps:
      - "Use connection pooling"
`;

      const startTime = Date.now();
      const result = compiler.compile(yaml, 'claude');
      const endTime = Date.now();
      const duration = endTime - startTime;

      // Full pipeline should complete in < 100ms for typical context
      expect(duration).toBeLessThan(100);
      expect(result.prompt).toBeDefined();
    });
  });

  describe('Error handling', () => {
    it('should handle invalid YAML gracefully', () => {
      const invalidYaml = `
metadata:
  version: "1.0.0"
  name: [invalid
    - nested structure
`;

      expect(() => compiler.compile(invalidYaml, 'claude')).toThrow();
    });

    it('should handle missing required fields', () => {
      const incompleteYaml = `
@context:
  name: "incomplete"
  version: "1.0.0"
  priority: 1

constraints:
  - text: "Missing ID field"
    priority: high
`;

      expect(() => compiler.compile(incompleteYaml, 'claude')).toThrow();
    });

    it('should handle invalid compilation target', () => {
      const yaml = `
@context:
  name: "test"
  version: "1.0.0"
  priority: 1
`;

      // @ts-expect-error Testing invalid target
      expect(() => compiler.compile(yaml, 'invalid-target')).toThrow();
    });
  });

  describe('Metrics validation', () => {
    it('should provide comprehensive metrics', () => {
      const yaml = `
@context:
  name: "metrics-test"
  version: "1.0.0"
  domain: "testing"
  priority: 5

constraints:
  - id: "m1"
    text: "First constraint"
    priority: high
  - id: "m2"
    text: "First constraint"
    priority: high
  - id: "m3"
    text: "Another constraint"
    priority: medium

`;

      const result = compiler.compile(yaml, 'claude');

      expect(result.metrics).toBeDefined();
      expect(result.metrics?.originalTokens).toBeGreaterThan(0);
      expect(result.metrics?.optimizedTokens).toBeGreaterThan(0);
      expect(result.metrics?.tokenReduction).toBeGreaterThan(0);
      expect(result.metrics?.duplicatesRemoved).toBeGreaterThanOrEqual(1);
      expect(result.metrics?.processingTimeMs).toBeGreaterThan(0);
      expect(result.metrics?.processingTimeMs).toBeLessThan(100);
    });

    it('should achieve target token reduction', () => {
      const yaml = `
@context:
  name: "reduction-test"
  version: "1.0.0"
  domain: "optimization"
  priority: 5

constraints:
  - id: "r1"
    text: "This is a duplicate constraint that appears multiple times"
    priority: high
  - id: "r2"
    text: "This is a duplicate constraint that appears multiple times"
    priority: high
  - id: "r3"
    text: "This is a duplicate constraint that appears multiple times"
    priority: high
  - id: "r4"
    text: "Similar constraint with overlapping content multiple times"
    priority: medium
  - id: "r5"
    text: "Similar constraint with overlapping content multiple times"
    priority: medium

procedures:
  - name: "optimization-rules"
    steps:
      - "Redundant text that repeats. Redundant text that repeats."
      - "More redundant content. More redundant content."
      - "Even more repetition. Even more repetition."
`;

      const result = compiler.compile(yaml, 'claude');

      // Should achieve >30% token reduction as per spec
      expect(result.metrics?.tokenReduction).toBeGreaterThan(30);
    });
  });
});
