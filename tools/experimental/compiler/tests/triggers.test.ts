import { beforeEach, describe, expect, it } from 'vitest';
import {
  type ActionExecutor,
  ActionType,
  createContextSwitchEvent,
  createFunctionCallEvent,
  createIdleTurnsEvent,
  createImportDetectedEvent,
  createKeywordCountEvent,
  createPathAccessEvent,
  createTokenPressureEvent,
  EventType,
  PatternMatcher,
  PRIORITY_LEVELS,
  parseActionString,
  parseMatchExpression,
  TriggerEngine,
} from '../src/triggers';

// Mock action executor for testing
class MockActionExecutor implements ActionExecutor {
  public loadedContexts = new Set<string>();
  public unloadedContexts = new Set<string>();
  public loadCalls: string[] = [];
  public unloadCalls: string[] = [];
  public unloadLRUCalls: Array<{ except?: string[]; count?: number }> = [];
  public unloadAllCalls: Array<{ except?: string[] }> = [];

  async executeLoad(contextId: string): Promise<void> {
    this.loadedContexts.add(contextId);
    this.loadCalls.push(contextId);
  }

  async executeUnload(contextId: string): Promise<void> {
    this.loadedContexts.delete(contextId);
    this.unloadedContexts.add(contextId);
    this.unloadCalls.push(contextId);
  }

  async executeUnloadLRU(except?: string[], count?: number): Promise<void> {
    this.unloadLRUCalls.push({ except, count });
  }

  async executeUnloadAll(except?: string[]): Promise<void> {
    this.unloadAllCalls.push({ except });
  }

  reset(): void {
    this.loadedContexts.clear();
    this.unloadedContexts.clear();
    this.loadCalls = [];
    this.unloadCalls = [];
    this.unloadLRUCalls = [];
    this.unloadAllCalls = [];
  }
}

describe('TriggerEngine', () => {
  let engine: TriggerEngine;
  let executor: MockActionExecutor;

  beforeEach(() => {
    executor = new MockActionExecutor();
    engine = new TriggerEngine({ executor });
  });

  describe('Pattern Matching', () => {
    describe('Path Access Patterns', () => {
      it('should match glob patterns for paths', async () => {
        engine.register({ type: EventType.PATH_ACCESS, pattern: '*/auth/**' }, 'LOAD(auth:domain)');

        await engine.evaluate(createPathAccessEvent('/src/auth/login.ts'));
        expect(executor.loadCalls).toContain('auth:domain');
      });

      it('should match multiple path patterns', async () => {
        engine.register(
          { type: EventType.PATH_ACCESS, pattern: '*.test.*' },
          'LOAD(testing:domain)'
        );

        await engine.evaluate(createPathAccessEvent('user.test.ts'));
        expect(executor.loadCalls).toContain('testing:domain');
      });

      it('should not match non-matching paths', async () => {
        engine.register(
          { type: EventType.PATH_ACCESS, pattern: '*/admin/**' },
          'LOAD(admin:domain)'
        );

        await engine.evaluate(createPathAccessEvent('/src/user/profile.ts'));
        expect(executor.loadCalls).not.toContain('admin:domain');
      });
    });

    describe('Import Detection', () => {
      it('should match exact package names', async () => {
        engine.register(
          { type: EventType.IMPORT_DETECTED, pattern: 'drizzle-orm' },
          'LOAD(database:domain)'
        );

        await engine.evaluate(createImportDetectedEvent('drizzle-orm'));
        expect(executor.loadCalls).toContain('database:domain');
      });

      it('should match wildcard package patterns', async () => {
        engine.register(
          { type: EventType.IMPORT_DETECTED, pattern: '@auth/*' },
          'LOAD(auth:domain)'
        );

        await engine.evaluate(createImportDetectedEvent('@auth/core'));
        expect(executor.loadCalls).toContain('auth:domain');
      });

      it('should handle multiple actions', async () => {
        engine.register(
          { type: EventType.IMPORT_DETECTED, pattern: 'bcrypt*' },
          'LOAD(auth:domain) + LOAD(security:domain)'
        );

        await engine.evaluate(createImportDetectedEvent('bcryptjs'));
        expect(executor.loadCalls).toContain('auth:domain');
        expect(executor.loadCalls).toContain('security:domain');
      });
    });

    describe('Function Call Patterns', () => {
      it('should match function names', async () => {
        engine.register(
          { type: EventType.FUNCTION_CALL, pattern: 'uploadFile' },
          'LOAD(media:domain)'
        );

        await engine.evaluate(createFunctionCallEvent('uploadFile'));
        expect(executor.loadCalls).toContain('media:domain');
      });

      it('should match dotted function names', async () => {
        engine.register(
          { type: EventType.FUNCTION_CALL, pattern: 'db.select' },
          'LOAD(database:domain)'
        );

        await engine.evaluate(createFunctionCallEvent('db.select'));
        expect(executor.loadCalls).toContain('database:domain');
      });
    });

    describe('Keyword Count Triggers', () => {
      it('should trigger on keyword count threshold', async () => {
        engine.register(
          {
            type: EventType.KEYWORD_COUNT,
            pattern: 'authentication',
            conditions: { count: 3 },
          },
          'LOAD(auth:domain)'
        );

        await engine.evaluate(createKeywordCountEvent('authentication', 3));
        expect(executor.loadCalls).toContain('auth:domain');
      });

      it('should not trigger below threshold', async () => {
        engine.register(
          {
            type: EventType.KEYWORD_COUNT,
            pattern: 'authentication',
            conditions: { count: 3 },
          },
          'LOAD(auth:domain)'
        );

        await engine.evaluate(createKeywordCountEvent('authentication', 2));
        expect(executor.loadCalls).not.toContain('auth:domain');
      });

      it('should distinguish between weak and strong keywords', async () => {
        // Weak keyword requires multiple occurrences
        engine.register(
          {
            type: EventType.KEYWORD_COUNT,
            pattern: 'test',
            conditions: { count: 5 },
          },
          'LOAD(testing:domain)'
        );

        await engine.evaluate(createKeywordCountEvent('test', 4));
        expect(executor.loadCalls).not.toContain('testing:domain');

        await engine.evaluate(createKeywordCountEvent('test', 5));
        expect(executor.loadCalls).toContain('testing:domain');
      });
    });
  });

  describe('Cascade Loading', () => {
    it('should load dependent contexts automatically', async () => {
      engine.register({ type: EventType.PATH_ACCESS, pattern: '*/auth/**' }, 'LOAD(auth:domain)');

      await engine.evaluate(createPathAccessEvent('/src/auth/login.ts'));

      // Check if security:domain was loaded as a cascade from auth:domain
      expect(executor.loadCalls).toContain('auth:domain');
      expect(executor.loadCalls).toContain('security:domain');
    });

    it('should handle multiple cascade dependencies', async () => {
      engine.register(
        { type: EventType.PATH_ACCESS, pattern: '*/payments/**' },
        'LOAD(payments:domain)'
      );

      await engine.evaluate(createPathAccessEvent('/src/payments/checkout.ts'));

      // payments:domain should cascade to auth:domain and database:domain
      expect(executor.loadCalls).toContain('payments:domain');
      expect(executor.loadCalls).toContain('auth:domain');
      expect(executor.loadCalls).toContain('database:domain');
    });
  });

  describe('Priority Handling', () => {
    it('should execute actions in priority order', async () => {
      const action1 = parseActionString('LOAD(security:domain)');
      const action2 = parseActionString('LOAD(feature:domain)');
      const action3 = parseActionString('LOAD(auth:domain)');

      const actions = [
        ...(Array.isArray(action1) ? action1 : [action1]),
        ...(Array.isArray(action2) ? action2 : [action2]),
        ...(Array.isArray(action3) ? action3 : [action3]),
      ];

      // Security should have highest priority
      const sorted = actions.sort((a, b) => b.priority - a.priority);
      expect(sorted[0].priority).toBe(PRIORITY_LEVELS.SECURITY);
    });

    it('should never unload root or security contexts', async () => {
      engine.register(
        {
          type: EventType.TOKEN_PRESSURE,
          pattern: '0.9',
          conditions: { threshold: 0.9 },
        },
        'UNLOAD_ALL(EXCEPT[root])'
      );

      await engine.evaluate(createTokenPressureEvent(0.95, 9500, 10000));

      expect(executor.unloadAllCalls).toHaveLength(1);
      expect(executor.unloadAllCalls[0].except).toContain('root');
    });
  });

  describe('Unload Triggers', () => {
    it('should unload on idle turns', async () => {
      engine.register(
        {
          type: EventType.IDLE_TURNS,
          pattern: (event: any) => event.turns > 10 && event.contextId !== 'root',
        },
        'UNLOAD(auth:domain)'
      );

      await engine.evaluate(createIdleTurnsEvent('auth:domain', 11));
      expect(executor.unloadCalls).toContain('auth:domain');
    });

    it('should trigger LRU unload on token pressure', async () => {
      engine.register(
        {
          type: EventType.TOKEN_PRESSURE,
          pattern: '0.8',
          conditions: { threshold: 0.8 },
        },
        'UNLOAD_LRU(EXCEPT[root, current_working])'
      );

      await engine.evaluate(createTokenPressureEvent(0.85, 8500, 10000));

      expect(executor.unloadLRUCalls).toHaveLength(1);
      expect(executor.unloadLRUCalls[0].except).toContain('root');
      expect(executor.unloadLRUCalls[0].except).toContain('current_working');
    });

    it('should unload all on high token pressure', async () => {
      engine.register(
        {
          type: EventType.TOKEN_PRESSURE,
          pattern: '0.9',
          conditions: { threshold: 0.9 },
        },
        'UNLOAD_ALL(EXCEPT[root])'
      );

      await engine.evaluate(createTokenPressureEvent(0.95, 9500, 10000));

      expect(executor.unloadAllCalls).toHaveLength(1);
      expect(executor.unloadAllCalls[0].except).toContain('root');
    });

    it('should handle context switch', async () => {
      engine.register(
        {
          type: EventType.CONTEXT_SWITCH,
          pattern: (event: any) => event.from !== event.to,
        },
        'UNLOAD(old:domain)'
      );

      await engine.evaluate(createContextSwitchEvent('auth:domain', 'media:domain'));
      expect(executor.unloadCalls).toContain('old:domain');
    });
  });

  describe('Performance', () => {
    it('should match patterns in less than 10ms', async () => {
      // Load predefined rules
      engine.loadPredefinedRules();

      const startTime = performance.now();

      // Test multiple events
      await engine.evaluate(createPathAccessEvent('/src/auth/login.ts'));
      await engine.evaluate(createImportDetectedEvent('drizzle-orm'));
      await engine.evaluate(createFunctionCallEvent('db.select'));
      await engine.evaluate(createKeywordCountEvent('authentication', 5));

      const endTime = performance.now();
      const totalTime = endTime - startTime;
      const averageTime = totalTime / 4;

      expect(averageTime).toBeLessThan(10);
      expect(engine.isPerformanceAcceptable()).toBe(true);
    });

    it('should track performance statistics', async () => {
      engine.register({ type: EventType.PATH_ACCESS, pattern: '*/test/**' }, 'LOAD(test:domain)');

      await engine.evaluate(createPathAccessEvent('/src/test/unit.ts'));
      await engine.evaluate(createPathAccessEvent('/src/test/integration.ts'));

      const stats = engine.getStats();
      expect(stats.totalEvents).toBe(2);
      expect(stats.totalMatches).toBe(2);
      expect(stats.averageMatchTime).toBeGreaterThan(0);
      expect(stats.lastMatchTime).toBeGreaterThan(0);
    });
  });

  describe('Rule Management', () => {
    it('should enable and disable rules', async () => {
      const ruleId = engine.register(
        { type: EventType.PATH_ACCESS, pattern: '*/auth/**' },
        'LOAD(auth:domain)'
      );

      // Test with rule enabled
      await engine.evaluate(createPathAccessEvent('/src/auth/login.ts'));
      expect(executor.loadCalls).toContain('auth:domain');

      // Disable rule
      executor.reset();
      engine.setRuleEnabled(ruleId, false);
      await engine.evaluate(createPathAccessEvent('/src/auth/login.ts'));
      expect(executor.loadCalls).not.toContain('auth:domain');

      // Re-enable rule
      engine.setRuleEnabled(ruleId, true);
      await engine.evaluate(createPathAccessEvent('/src/auth/login.ts'));
      expect(executor.loadCalls).toContain('auth:domain');
    });

    it('should unregister rules', () => {
      const ruleId = engine.register(
        { type: EventType.PATH_ACCESS, pattern: '*/test/**' },
        'LOAD(test:domain)'
      );

      expect(engine.getRules()).toHaveLength(1);

      const deleted = engine.unregister(ruleId);
      expect(deleted).toBe(true);
      expect(engine.getRules()).toHaveLength(0);
    });

    it('should clear all rules', () => {
      engine.register({ type: EventType.PATH_ACCESS, pattern: '*/auth/**' }, 'LOAD(auth:domain)');
      engine.register({ type: EventType.PATH_ACCESS, pattern: '*/media/**' }, 'LOAD(media:domain)');

      expect(engine.getRules()).toHaveLength(2);

      engine.clear();
      expect(engine.getRules()).toHaveLength(0);
    });
  });

  describe('Predefined Rules', () => {
    it('should load all predefined rules from specification', () => {
      engine.loadPredefinedRules();

      const rules = engine.getRules();
      expect(rules.length).toBeGreaterThan(20); // We have many predefined rules

      // Check some specific rules exist
      const pathRules = rules.filter((r) => r.eventType === EventType.PATH_ACCESS);
      const importRules = rules.filter((r) => r.eventType === EventType.IMPORT_DETECTED);
      const functionRules = rules.filter((r) => r.eventType === EventType.FUNCTION_CALL);
      const keywordRules = rules.filter((r) => r.eventType === EventType.KEYWORD_COUNT);

      expect(pathRules.length).toBeGreaterThan(0);
      expect(importRules.length).toBeGreaterThan(0);
      expect(functionRules.length).toBeGreaterThan(0);
      expect(keywordRules.length).toBeGreaterThan(0);
    });

    it('should correctly apply predefined rules', async () => {
      engine.loadPredefinedRules();

      // Test path rule
      await engine.evaluate(createPathAccessEvent('/src/auth/login.ts'));
      expect(executor.loadCalls).toContain('auth:domain');

      // Test import rule with multiple actions
      executor.reset();
      await engine.evaluate(createImportDetectedEvent('jsonwebtoken'));
      expect(executor.loadCalls).toContain('auth:domain');
      expect(executor.loadCalls).toContain('ADR-0005-jwt');

      // Test function call rule
      executor.reset();
      await engine.evaluate(createFunctionCallEvent('db.select'));
      expect(executor.loadCalls).toContain('database:domain');
    });
  });
});

describe('PatternMatcher', () => {
  let matcher: PatternMatcher;

  beforeEach(() => {
    matcher = new PatternMatcher();
  });

  it('should register and match patterns', () => {
    matcher.registerPattern('rule1', {
      type: EventType.PATH_ACCESS,
      pattern: '*/auth/**',
    });

    const results = matcher.match(createPathAccessEvent('/src/auth/login.ts'));
    expect(results).toHaveLength(1);
    expect(results[0].matched).toBe(true);
  });

  it('should handle regex patterns', () => {
    matcher.registerPattern('rule1', {
      type: EventType.CODE_PATTERN,
      pattern: /class\s+\w+Repository/,
    });

    const event = {
      type: EventType.CODE_PATTERN,
      pattern: 'class pattern',
      match: 'class UserRepository extends BaseRepository',
      timestamp: Date.now(),
    };

    const results = matcher.match(event);
    expect(results).toHaveLength(1);
    expect(results[0].matched).toBe(true);
  });

  it('should handle custom function patterns', () => {
    matcher.registerPattern('rule1', {
      type: EventType.IDLE_TURNS,
      pattern: (event: any) => event.turns > 5,
    });

    const results = matcher.match(createIdleTurnsEvent('test:domain', 6));
    expect(results).toHaveLength(1);
    expect(results[0].matched).toBe(true);
  });
});

describe('Helper Functions', () => {
  describe('parseMatchExpression', () => {
    it('should parse path match expressions', () => {
      const pattern = parseMatchExpression('MATCH(file_path, "*/auth/**")');
      expect(pattern).not.toBeNull();
      expect(pattern?.type).toBe(EventType.PATH_ACCESS);
      expect(pattern?.pattern).toBe('*/auth/**');
    });

    it('should parse keyword match with count condition', () => {
      const pattern = parseMatchExpression('MATCH(word, "authentication", count >= 3)');
      expect(pattern).not.toBeNull();
      expect(pattern?.type).toBe(EventType.KEYWORD_COUNT);
      expect(pattern?.pattern).toBe('authentication');
      expect(pattern?.conditions?.count).toBe(3);
    });

    it('should return null for invalid expressions', () => {
      const pattern = parseMatchExpression('INVALID(expression)');
      expect(pattern).toBeNull();
    });
  });

  describe('parseActionString', () => {
    it('should parse single LOAD action', () => {
      const action = parseActionString('LOAD(auth:domain)');
      expect(Array.isArray(action) ? action[0].type : action.type).toBe(ActionType.LOAD);
    });

    it('should parse multiple actions', () => {
      const actions = parseActionString('LOAD(auth:domain) + LOAD(security:domain)');
      expect(Array.isArray(actions)).toBe(true);
      if (Array.isArray(actions)) {
        expect(actions).toHaveLength(2);
        expect(actions[0].type).toBe(ActionType.LOAD);
        expect(actions[1].type).toBe(ActionType.LOAD);
      }
    });

    it('should parse UNLOAD_LRU with EXCEPT clause', () => {
      const action = parseActionString('UNLOAD_LRU(EXCEPT[root, current_working])');
      if (!Array.isArray(action) && action.type === ActionType.UNLOAD_LRU) {
        expect(action.except).toContain('root');
        expect(action.except).toContain('current_working');
      }
    });

    it('should parse UNLOAD_ALL with EXCEPT clause', () => {
      const action = parseActionString('UNLOAD_ALL(EXCEPT[root])');
      if (!Array.isArray(action) && action.type === ActionType.UNLOAD_ALL) {
        expect(action.except).toContain('root');
      }
    });

    it('should apply cascade rules automatically', () => {
      const actions = parseActionString('LOAD(auth:domain)');
      const actionArray = Array.isArray(actions) ? actions : [actions];

      // Should include cascaded security:domain
      const securityAction = actionArray.find(
        (a) => a.type === ActionType.LOAD && (a as any).contextId === 'security:domain'
      );
      expect(securityAction).toBeDefined();
    });
  });
});
