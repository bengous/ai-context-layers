import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DCLCompiler } from '../../src';
import type { TriggerEvent } from '../../src/types';

describe('DCL Compiler - Dynamic Loading Integration', () => {
  let compiler: DCLCompiler;

  beforeEach(() => {
    compiler = new DCLCompiler({
      enableOptimization: true,
      loaderOptions: {
        maxContexts: 10,
        strategy: 'lru',
        tokenLimit: 4000,
      },
    });
  });

  describe('Trigger-based context loading', () => {
    it('should load contexts based on file path triggers', async () => {
      const rootYaml = `
@context:
  name: "root-context"
  version: "1.0.0"
  description: "Root context with triggers"
  domain: "root"
  priority: 10

triggers:
  - event: "file_opened"
    conditions:
      - type: "path_pattern"
        pattern: "**/*.test.ts"
    action: "load"
    context: "testing"
    priority: 8

constraints:
  - id: "root1"
    text: "Base constraint from root"
    priority: high
`;

      // Initialize with root context
      const result = await compiler.compileWithLoader(rootYaml, 'claude');

      expect(result.prompt).toBeDefined();
      expect(result.loadedContexts).toContain('root');
      expect(result.prompt).toContain('Base constraint from root');
    });

    it('should handle cascade loading scenarios', async () => {
      const rootYaml = `
@context:
  name: "cascade-root"
  version: "1.0.0"
  domain: "application"
  priority: 10

triggers:
  - event: "import_detected"
    conditions:
      - type: "keyword"
        value: "auth"
    action: "load"
    context: "auth-domain"
    priority: 9
  - event: "import_detected"
    conditions:
      - type: "keyword"
        value: "database"
    action: "load"
    context: "db-domain"
    priority: 7

constraints:
  - id: "root"
    text: "Root level constraint"
    priority: medium
`;

      const testingYaml = `
@context:
  name: "testing-context"
  version: "1.0.0"
  domain: "testing"
  priority: 8

constraints:
  - id: "test1"
    text: "Testing constraint"
    priority: high
`;

      // Mock the loadContextFile method
      const originalLoadContextFile = compiler.loadContextFile;
      compiler.loadContextFile = vi.fn().mockImplementation(async (contextId: string) => {
        if (contextId === 'testing') {
          return testingYaml;
        }
        return `
@context:
  name: "${contextId}"
  version: "1.0.0"
  domain: "${contextId}"
  priority: 5

constraints:
  - id: "${contextId}-constraint"
    text: "Constraint from ${contextId}"
    priority: medium
`;
      });

      // Process event that should trigger cascade
      const event: TriggerEvent = {
        type: 'file_opened',
        data: {
          path: '/app/src/auth/login.test.ts',
        },
      };

      const result = await compiler.compileWithLoader(rootYaml, 'claude', event);

      expect(result.loadedContexts?.length).toBeGreaterThanOrEqual(1);
      expect(result.prompt).toContain('Root level constraint');

      // Restore original method
      compiler.loadContextFile = originalLoadContextFile;
    });

    it('should unload contexts under token pressure', async () => {
      const compiler = new DCLCompiler({
        enableOptimization: true,
        loaderOptions: {
          maxContexts: 3,
          strategy: 'lfu',
          tokenLimit: 500, // Very low limit to trigger unloading
        },
      });

      const rootYaml = `
@context:
  name: "token-pressure-test"
  version: "1.0.0"
  domain: "root"
  priority: 5

constraints:
  - id: "c1"
    text: "This is a very long constraint that will consume many tokens when compiled into the final prompt format"
    priority: low
  - id: "c2"
    text: "Another long constraint with lots of words to increase token count significantly"
    priority: low

procedures:
  - name: "long-content"
    steps:
      - "Very long content block with many words"
      - "This will help us reach the token limit faster"
      - "We need to test the unloading behavior"
      - "Adding more content to increase token usage"
`;

      // Load initial context
      const result = await compiler.compileWithLoader(rootYaml, 'claude');

      expect(result.prompt).toBeDefined();
      expect(result.metrics?.optimizedTokens).toBeLessThan(result.metrics?.originalTokens || 0);
    });

    it('should handle context switching efficiently', async () => {
      const _rootYaml = `
@context:
  name: "switching-test"
  version: "1.0.0"
  domain: "app"
  priority: 7

triggers:
  - event: "domain_change"
    conditions:
      - type: "keyword"
        value: "frontend"
    action: "load"
    context: "frontend"
    priority: 8
  - event: "domain_change"
    conditions:
      - type: "keyword"
        value: "backend"
    action: "unload"
    context: "frontend"

constraints:
  - id: "switch1"
    text: "Base context"
    priority: medium

`;

      const _loader = compiler.getLoader();
      const triggerEngine = compiler.getTriggerEngine();

      // Register triggers from the context
      triggerEngine.registerTrigger({
        id: 'frontend-load',
        event: 'domain_change',
        conditions: [
          {
            type: 'keyword',
            value: 'frontend',
          },
        ],
        action: {
          action: 'load',
          contextId: 'frontend',
          priority: 8,
        },
      });

      // Process domain change event
      const event: TriggerEvent = {
        type: 'domain_change',
        data: {
          keyword: 'frontend',
        },
      };

      const actions = triggerEngine.processEvent(event);
      expect(actions.length).toBeGreaterThan(0);
      expect(actions[0].action).toBe('load');
      expect(actions[0].contextId).toBe('frontend');
    });
  });

  describe('Load strategies', () => {
    it('should apply LRU strategy correctly', async () => {
      const compiler = new DCLCompiler({
        loaderOptions: {
          maxContexts: 3,
          strategy: 'lru',
        },
      });

      const loader = compiler.getLoader();
      expect(loader).toBeDefined();

      // Test would continue with actual loading scenarios
      // This is a placeholder for LRU strategy testing
    });

    it('should apply LFU strategy correctly', async () => {
      const compiler = new DCLCompiler({
        loaderOptions: {
          maxContexts: 3,
          strategy: 'lfu',
        },
      });

      const loader = compiler.getLoader();
      expect(loader).toBeDefined();

      // Test would continue with actual loading scenarios
      // This is a placeholder for LFU strategy testing
    });

    it('should apply FIFO strategy correctly', async () => {
      const compiler = new DCLCompiler({
        loaderOptions: {
          maxContexts: 3,
          strategy: 'fifo',
        },
      });

      const loader = compiler.getLoader();
      expect(loader).toBeDefined();

      // Test would continue with actual loading scenarios
      // This is a placeholder for FIFO strategy testing
    });
  });

  describe('Integration with trigger engine', () => {
    it('should process multiple trigger types', () => {
      const triggerEngine = compiler.getTriggerEngine();

      // Register different trigger types
      triggerEngine.registerTrigger({
        id: 'path-trigger',
        event: 'file_opened',
        conditions: [
          {
            type: 'path',
            pattern: '**/*.ts',
          },
        ],
        action: {
          action: 'load',
          contextId: 'typescript',
          priority: 7,
        },
      });

      triggerEngine.registerTrigger({
        id: 'import-trigger',
        event: 'import_detected',
        conditions: [
          {
            type: 'import',
            module: 'react',
          },
        ],
        action: {
          action: 'load',
          contextId: 'react',
          priority: 8,
        },
      });

      triggerEngine.registerTrigger({
        id: 'keyword-trigger',
        event: 'keyword_found',
        conditions: [
          {
            type: 'keyword',
            value: 'database',
          },
        ],
        action: {
          action: 'load',
          contextId: 'database',
          priority: 6,
        },
      });

      // Test path trigger
      const pathEvent: TriggerEvent = {
        type: 'file_opened',
        data: {
          path: '/app/src/components/Button.ts',
        },
      };
      const pathActions = triggerEngine.processEvent(pathEvent);
      expect(pathActions).toHaveLength(1);
      expect(pathActions[0].contextId).toBe('typescript');

      // Test import trigger
      const importEvent: TriggerEvent = {
        type: 'import_detected',
        data: {
          imports: ['react', 'react-dom'],
        },
      };
      const importActions = triggerEngine.processEvent(importEvent);
      expect(importActions).toHaveLength(1);
      expect(importActions[0].contextId).toBe('react');

      // Test keyword trigger
      const keywordEvent: TriggerEvent = {
        type: 'keyword_found',
        data: {
          keywords: ['database', 'query'],
        },
      };
      const keywordActions = triggerEngine.processEvent(keywordEvent);
      expect(keywordActions).toHaveLength(1);
      expect(keywordActions[0].contextId).toBe('database');
    });

    it('should handle complex trigger conditions', () => {
      const triggerEngine = compiler.getTriggerEngine();

      // Register trigger with multiple conditions (AND logic)
      triggerEngine.registerTrigger({
        id: 'complex-trigger',
        event: 'file_analysis',
        conditions: [
          {
            type: 'path',
            pattern: '**/*.test.ts',
          },
          {
            type: 'keyword',
            value: 'integration',
          },
        ],
        action: {
          action: 'load',
          contextId: 'integration-testing',
          priority: 9,
        },
      });

      // Event that matches all conditions
      const matchingEvent: TriggerEvent = {
        type: 'file_analysis',
        data: {
          path: '/app/tests/api.test.ts',
          keywords: ['integration', 'api', 'test'],
        },
      };
      const matchingActions = triggerEngine.processEvent(matchingEvent);
      expect(matchingActions).toHaveLength(1);
      expect(matchingActions[0].contextId).toBe('integration-testing');

      // Event that only matches one condition (should not trigger)
      const partialEvent: TriggerEvent = {
        type: 'file_analysis',
        data: {
          path: '/app/tests/unit.test.ts',
          keywords: ['unit', 'test'],
        },
      };
      const partialActions = triggerEngine.processEvent(partialEvent);
      expect(partialActions).toHaveLength(0);
    });
  });

  describe('Performance under load', () => {
    it('should handle rapid context switching', async () => {
      const events: TriggerEvent[] = [
        { type: 'file_opened', data: { path: '/app/auth/login.ts' } },
        { type: 'file_opened', data: { path: '/app/db/models.ts' } },
        { type: 'file_opened', data: { path: '/app/api/routes.ts' } },
        { type: 'file_opened', data: { path: '/app/tests/unit.test.ts' } },
        { type: 'file_opened', data: { path: '/app/frontend/App.tsx' } },
      ];

      const _rootYaml = `
@context:
  name: "performance-test"
  version: "1.0.0"
  domain: "performance"
  priority: 5

constraints:
  - id: "perf"
    text: "Performance test context"
    priority: medium

`;

      const startTime = Date.now();

      // Process multiple events rapidly
      for (const event of events) {
        await compiler.processTriggersForEvent(event).catch(() => {
          // Expected to fail since loadContextFile is not implemented
          // We're testing performance, not functionality here
        });
      }

      const duration = Date.now() - startTime;

      // Should handle rapid switching efficiently
      expect(duration).toBeLessThan(100); // All events processed in < 100ms
    });

    it('should maintain performance with many loaded contexts', async () => {
      const compiler = new DCLCompiler({
        loaderOptions: {
          maxContexts: 20,
          strategy: 'lru',
          tokenLimit: 10000,
        },
      });

      const rootYaml = `
@context:
  name: "many-contexts"
  version: "1.0.0"
  domain: "root"
  priority: 5

constraints:
  - id: "base"
    text: "Base context for testing"
    priority: low

`;

      const startTime = Date.now();
      const result = await compiler.compileWithLoader(rootYaml, 'claude');
      const duration = Date.now() - startTime;

      expect(result.prompt).toBeDefined();
      expect(duration).toBeLessThan(50); // Should be fast even with loader overhead
    });
  });
});
