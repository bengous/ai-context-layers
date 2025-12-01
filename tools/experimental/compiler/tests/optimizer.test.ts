// Tests for the optimizer module
// Validates deduplication, attention positioning, and token reduction

import { beforeEach, describe, expect, it } from 'vitest';
import {
  AttentionPositioner,
  Deduplicator,
  groupSimilarConstraints,
  Optimizer,
} from '../src/optimizer';

describe('Deduplicator', () => {
  let deduplicator: Deduplicator;

  beforeEach(() => {
    deduplicator = new Deduplicator();
  });

  it('should remove exact duplicate constraints', () => {
    const input = `
CRITICAL: Never modify production database
IMPORTANT: Always validate inputs
CRITICAL: Never modify production database
Always validate inputs
    `.trim();

    const result = deduplicator.deduplicate(input);

    expect(result).toContain('Never modify production database');
    expect(result).toContain('Always validate inputs');
    expect(result).toContain('see');

    // Count occurrences of the actual constraint text (not references)
    const neverCount = (result.match(/Never modify production database/g) || []).length;
    const alwaysCount = (result.match(/Always validate inputs/g) || []).length;

    expect(neverCount).toBe(1);
    expect(alwaysCount).toBe(1);
  });

  it('should merge similar constraints', () => {
    const input = `
NEVER commit secrets to git
NEVER commit passwords to git
NEVER commit API keys to git
    `.trim();

    const dedup = new Deduplicator({ mergeThreshold: 0.6 });
    const result = dedup.deduplicate(input);

    // Should merge the similar constraints
    expect(result.length).toBeLessThan(input.length);
  });

  it('should preserve different constraint types', () => {
    const input = `
CRITICAL: Database operations must use transactions
IMPORTANT: Log all errors
THRESHOLD: LOC must not exceed 200
Procedure: deployment
    `.trim();

    const result = deduplicator.deduplicate(input);

    expect(result).toContain('CRITICAL:');
    expect(result).toContain('IMPORTANT:');
    expect(result).toContain('THRESHOLD:');
    expect(result).toContain('Procedure:');
  });

  it('should calculate token reduction correctly', () => {
    const original = `This is a test. ${'This is a test. '.repeat(5)}`;
    const deduplicated = deduplicator.deduplicate(original);

    const reduction = deduplicator.calculateTokenReduction(original, deduplicated);
    expect(reduction).toBeGreaterThan(0);
    expect(reduction).toBeLessThanOrEqual(100);
  });
});

describe('AttentionPositioner', () => {
  let positioner: AttentionPositioner;

  beforeEach(() => {
    positioner = new AttentionPositioner();
  });

  it('should position critical constraints at edges', () => {
    const input = `
## MAIN CONTENT
Some regular content here
CRITICAL: Never expose secrets
More regular content
IMPORTANT: Validate all inputs
Even more content
    `.trim();

    const result = positioner.positionForAttention(input);

    // Critical should appear near the start
    const lines = result.split('\n');
    const criticalIndex = lines.findIndex((line) => line.includes('Never expose secrets'));
    expect(criticalIndex).toBeLessThan(10);

    // Should also appear at the end
    const lastCriticalIndex = lines.findLastIndex((line) => line.includes('Never expose secrets'));
    expect(lastCriticalIndex).toBeGreaterThan(criticalIndex);
  });

  it('should place important rules at start', () => {
    const input = `
Some content
IMPORTANT: Always use TypeScript
More content
ALWAYS check permissions
Final content
    `.trim();

    const result = positioner.positionForAttention(input);
    const lines = result.split('\n');

    // Important items should be in the first third
    const importantIndex = lines.findIndex(
      (line) => line.includes('Always use TypeScript') || line.includes('check permissions')
    );
    expect(importantIndex).toBeLessThan(lines.length / 3);
  });

  it('should place reminders at end', () => {
    const input = `
Main content here
REMINDER: Review before deploying
More main content
Remember: Test thoroughly
    `.trim();

    const result = positioner.positionForAttention(input);
    const lines = result.split('\n');

    // Reminders should be in the last third
    const reminderIndex = lines.findIndex(
      (line) => line.includes('Review before deploying') || line.includes('Test thoroughly')
    );
    expect(reminderIndex).toBeGreaterThan(lines.length * 0.5);
  });

  it('should handle repetition for critical items', () => {
    const positioner = new AttentionPositioner({ criticalRepetitions: 3 });

    const input = `
CRITICAL: Security is paramount
Regular content here
More content
    `.trim();

    const result = positioner.positionForAttention(input);

    // Count occurrences of the critical constraint
    const occurrences = (result.match(/Security is paramount/g) || []).length;
    expect(occurrences).toBeGreaterThanOrEqual(2);
  });

  it('should preserve structure when requested', () => {
    const positioner = new AttentionPositioner({ preserveStructure: true });

    const input = `
## Section One
Content for section one

## Section Two
Content for section two

## Section Three
Content for section three
    `.trim();

    const result = positioner.positionForAttention(input);

    // Should maintain section headers
    expect(result).toContain('Section');
  });
});

describe('Optimizer', () => {
  let optimizer: Optimizer;

  beforeEach(() => {
    optimizer = new Optimizer();
  });

  it('should reduce token count by at least 30%', () => {
    const input = `
## CRITICAL REQUIREMENTS
CRITICAL: Never modify production database without backup
CRITICAL: Never expose API keys in logs
CRITICAL: Never bypass authentication

## IMPORTANT REQUIREMENTS  
IMPORTANT: Always validate user inputs
IMPORTANT: Always use parameterized queries
IMPORTANT: Always log errors with context

## MAIN CONTENT
Procedure: deployment
Pre-conditions:
  1. All tests pass
  2. Code review completed
Steps:
  1. Create backup
  2. Deploy to staging
  3. Run smoke tests
  4. Deploy to production
Post-conditions:
  1. All services healthy
  2. No errors in logs

THRESHOLD: LOC must not exceed 200
THRESHOLD: Files must not exceed 10

## REMINDERS
CRITICAL: Never modify production database without backup
IMPORTANT: Always validate user inputs
Remember: Check logs after deployment
    `.trim();

    const result = optimizer.optimize(input);
    const metrics = optimizer.getMetrics();

    expect(metrics).not.toBeNull();
    expect(metrics?.reductionPercentage).toBeGreaterThanOrEqual(30);
    expect(result.length).toBeLessThan(input.length);
  });

  it('should preserve semantic meaning', () => {
    const input = `
CRITICAL: Never commit secrets
IMPORTANT: Always review code
THRESHOLD: LOC must not exceed 500
Procedure: testing
Steps:
  1. Run unit tests
  2. Run integration tests
  3. Check coverage
    `.trim();

    const optimizer = new Optimizer({ preserveSemantics: true });
    const result = optimizer.optimize(input);
    const metrics = optimizer.getMetrics();

    // Semantic score should be high
    expect(metrics?.semanticScore).toBeGreaterThan(0.8);

    // Key elements should be preserved
    expect(result).toContain('secrets');
    expect(result).toContain('review');
    expect(result).toContain('500');
    expect(result).toContain('tests');
  });

  it('should work in aggressive mode', () => {
    const optimizer = new Optimizer({ mode: 'aggressive' });

    const input = `
CRITICAL: This is a very important constraint that must not be violated
IMPORTANT: Please ensure that you always follow this rule carefully
It is important to remember that you should validate all inputs
    `.trim();

    const result = optimizer.optimize(input);
    const metrics = optimizer.getMetrics();

    expect(metrics?.reductionPercentage).toBeGreaterThan(35);
    expect(result.length).toBeLessThan(input.length * 0.65);
  });

  it('should work in conservative mode', () => {
    const optimizer = new Optimizer({ mode: 'conservative' });

    const input = `
CRITICAL: Security rule
IMPORTANT: Performance rule
Regular content here
    `.trim();

    const _result = optimizer.optimize(input);
    const metrics = optimizer.getMetrics();

    // Should still reduce but less aggressively
    expect(metrics?.reductionPercentage).toBeGreaterThan(10);
    expect(metrics?.semanticScore).toBeGreaterThan(0.9);
  });

  it('should handle edge cases', () => {
    // Empty input
    expect(optimizer.optimize('')).toBe('');

    // Single line
    const singleLine = 'CRITICAL: Single constraint';
    const optimizedSingle = optimizer.optimize(singleLine);
    expect(optimizedSingle).toContain('Single constraint');

    // Only duplicates
    const duplicates = 'Test\nTest\nTest\nTest';
    const optimizedDuplicates = optimizer.optimize(duplicates);
    expect(optimizedDuplicates.length).toBeLessThan(duplicates.length);
  });

  it('should integrate deduplication and attention positioning', () => {
    const input = `
Regular content at the start
CRITICAL: Database rule
More regular content
CRITICAL: Database rule
IMPORTANT: Logging rule
Even more content
CRITICAL: Database rule
IMPORTANT: Logging rule
Final regular content
    `.trim();

    const result = optimizer.optimize(input);

    // Should deduplicate
    const databaseRuleCount = (result.match(/Database rule/g) || []).length;
    expect(databaseRuleCount).toBeLessThan(3);

    // Should position critical at edges
    const lines = result.split('\n');
    const firstCriticalIndex = lines.findIndex((line) => line.includes('Database rule'));
    expect(firstCriticalIndex).toBeLessThan(lines.length / 3);
  });
});

describe('groupSimilarConstraints', () => {
  it('should group similar constraints together', () => {
    const constraints = [
      'Never commit secrets',
      'Never commit passwords',
      'Always validate inputs',
      'Always validate parameters',
      'Check permissions',
    ];

    const groups = groupSimilarConstraints(constraints, 0.5);

    // Should have at least 2 groups (commit group and validate group)
    expect(groups.size).toBeGreaterThanOrEqual(2);

    // Check that similar items are grouped
    let hasCommitGroup = false;
    let hasValidateGroup = false;

    for (const [_, group] of groups) {
      if (group.some((c) => c.includes('commit'))) {
        hasCommitGroup = true;
        expect(group.length).toBeGreaterThanOrEqual(2);
      }
      if (group.some((c) => c.includes('validate'))) {
        hasValidateGroup = true;
        expect(group.length).toBeGreaterThanOrEqual(2);
      }
    }

    expect(hasCommitGroup).toBe(true);
    expect(hasValidateGroup).toBe(true);
  });
});

describe('Integration with Compiler', () => {
  it('should optimize compiler output', async () => {
    // Import the compiler
    const { ContextCompiler } = await import('../src/compiler/compiler');
    const compiler = new ContextCompiler();

    // Create a test context
    const context = {
      '@context': {
        type: 'feature' as const,
        id: 'test-feature',
        version: 1,
      },
      '!constraints': {
        never: ['commit secrets', 'expose passwords', 'skip validation'],
        always: ['use encryption', 'validate inputs', 'log errors'],
        threshold: {
          loc: 200,
          files: 10,
          action: 'abort' as const,
        },
      },
      '~procedures': {
        deployment: {
          pre: ['backup database', 'notify team'],
          steps: ['deploy to staging', 'run tests', 'deploy to production'],
          post: ['verify health', 'check logs'],
          validate: ['all tests pass', 'no errors'],
        },
      },
    };

    // Compile the context
    const compiled = compiler.compile(context, 'claude');

    // Optimize the compiled output
    const optimizer = new Optimizer({ targetReduction: 30 });
    const optimized = optimizer.optimize(compiled);
    const metrics = optimizer.getMetrics();

    // Verify optimization
    expect(metrics).not.toBeNull();
    expect(metrics?.reductionPercentage).toBeGreaterThan(25);
    expect(metrics?.semanticScore).toBeGreaterThan(0.85);

    // Verify key elements are preserved
    expect(optimized).toContain('secrets');
    expect(optimized).toContain('encryption');
    expect(optimized).toContain('deployment');
    expect(optimized).toContain('200');
  });
});
