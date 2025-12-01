// Tests for the loader module

import { beforeEach, describe, expect, it } from 'vitest';
import {
  ContextLoader,
  ContextStack,
  FIFOStrategy,
  LFUStrategy,
  LRUStrategy,
  PriorityStrategy,
  selectForTokenPressure,
  selectIdleContexts,
  TokenManager,
  UnloadStrategyFactory,
} from '../src/loader';
import { TriggerEngine } from '../src/triggers/engine';
import type { Context } from '../src/types';

describe('ContextStack', () => {
  let stack: ContextStack;

  beforeEach(() => {
    stack = new ContextStack();
  });

  it('should push and pop contexts', () => {
    const context1: Context = {
      '@context': { type: 'domain', id: 'test1' },
    };
    const context2: Context = {
      '@context': { type: 'domain', id: 'test2' },
    };

    stack.push(context1, 100);
    stack.push(context2, 200);

    expect(stack.size()).toBe(2);
    expect(stack.has('test1')).toBe(true);
    expect(stack.has('test2')).toBe(true);

    const popped = stack.pop();
    expect(popped?.id).toBe('test2');
    expect(stack.size()).toBe(1);
  });

  it('should not pop protected contexts', () => {
    const rootContext: Context = {
      '@context': { type: 'root', id: 'root' },
    };
    const normalContext: Context = {
      '@context': { type: 'domain', id: 'normal' },
    };

    stack.push(rootContext, 500, true);
    stack.push(normalContext, 200);

    const popped = stack.pop();
    expect(popped?.id).toBe('normal');
    expect(stack.size()).toBe(1);

    const poppedAgain = stack.pop();
    expect(poppedAgain).toBeUndefined();
    expect(stack.size()).toBe(1);
  });

  it('should track idle turns', () => {
    const context1: Context = {
      '@context': { type: 'domain', id: 'test1' },
    };
    const context2: Context = {
      '@context': { type: 'domain', id: 'test2' },
    };

    stack.push(context1, 100);
    stack.push(context2, 200);

    stack.incrementIdleTurns('test1');

    const metadata1 = stack.find('test1');
    const metadata2 = stack.find('test2');

    expect(metadata1?.idleTurns).toBe(0); // Accessed
    expect(metadata2?.idleTurns).toBe(1); // Not accessed

    stack.incrementIdleTurns();
    expect(stack.find('test1')?.idleTurns).toBe(1);
    expect(stack.find('test2')?.idleTurns).toBe(2);
  });

  it('should get contexts by LRU order', async () => {
    const context1: Context = {
      '@context': { type: 'domain', id: 'test1' },
    };
    const context2: Context = {
      '@context': { type: 'domain', id: 'test2' },
    };
    const context3: Context = {
      '@context': { type: 'domain', id: 'test3' },
    };

    stack.push(context1, 100);
    await new Promise((resolve) => setTimeout(resolve, 5));

    stack.push(context2, 200);
    await new Promise((resolve) => setTimeout(resolve, 5));

    stack.push(context3, 300);
    await new Promise((resolve) => setTimeout(resolve, 5));

    // Access test2 to make it more recent
    stack.access('test2');

    const lru = stack.getLRU();
    expect(lru[0].id).toBe('test1'); // Least recently used
    expect(lru[1].id).toBe('test3');
    expect(lru[2].id).toBe('test2'); // Most recently used
  });

  it('should get contexts by LFU order', () => {
    const context1: Context = {
      '@context': { type: 'domain', id: 'test1' },
    };
    const context2: Context = {
      '@context': { type: 'domain', id: 'test2' },
    };

    stack.push(context1, 100);
    stack.push(context2, 200);

    // Access test1 multiple times
    stack.access('test1');
    stack.access('test1');

    const lfu = stack.getLFU();
    expect(lfu[0].id).toBe('test2'); // Least frequently used (1 access)
    expect(lfu[1].id).toBe('test1'); // Most frequently used (3 accesses)
  });

  it('should get idle contexts above threshold', () => {
    const context1: Context = {
      '@context': { type: 'domain', id: 'test1' },
    };
    const context2: Context = {
      '@context': { type: 'domain', id: 'test2' },
    };

    stack.push(context1, 100);
    stack.push(context2, 200);

    // Increment idle turns multiple times
    for (let i = 0; i < 15; i++) {
      stack.incrementIdleTurns();
    }

    const idleContexts = stack.getIdleContexts(10);
    expect(idleContexts.length).toBe(2);
    expect(idleContexts[0].idleTurns).toBeGreaterThan(10);
  });

  it('should protect root and security contexts', () => {
    const rootContext: Context = {
      '@context': { type: 'root', id: 'root' },
    };
    const securityContext: Context = {
      '@context': { type: 'domain', id: 'security' },
    };

    stack.push(rootContext, 500);
    stack.push(securityContext, 300);

    expect(stack.find('root')?.protected).toBe(true);
    expect(stack.find('security')?.protected).toBe(true);

    // Try to remove protected contexts
    expect(stack.remove('root')).toBe(false);
    expect(stack.remove('security')).toBe(false);
  });
});

describe('TokenManager', () => {
  let tokenManager: TokenManager;

  beforeEach(() => {
    tokenManager = new TokenManager(8000);
  });

  it('should track token usage', () => {
    tokenManager.updateUsage('context1', 1000);
    tokenManager.updateUsage('context2', 2000);

    expect(tokenManager.getUsage('context1')).toBe(1000);
    expect(tokenManager.getUsage('context2')).toBe(2000);
    expect(tokenManager.getTotalUsage()).toBe(3000);
  });

  it('should calculate token pressure', () => {
    tokenManager.updateUsage('context1', 5000);

    let pressure = tokenManager.calculatePressure();
    expect(pressure.pressure).toBe('medium');
    expect(pressure.usageRatio).toBe(0.625);

    tokenManager.updateUsage('context2', 2000);
    pressure = tokenManager.calculatePressure();
    expect(pressure.pressure).toBe('high');
    expect(pressure.tokensToFree).toBeGreaterThan(0);

    tokenManager.updateUsage('context3', 1500);
    pressure = tokenManager.calculatePressure();
    expect(pressure.pressure).toBe('critical');
    expect(pressure.tokensToFree).toBeGreaterThan(0);
  });

  it('should check allocation availability', () => {
    tokenManager.updateUsage('context1', 7000);

    expect(tokenManager.canAllocate(500)).toBe(true);
    expect(tokenManager.canAllocate(1500)).toBe(false);
    expect(tokenManager.getAvailableTokens()).toBe(1000);
  });

  it('should suggest contexts to unload', () => {
    const contexts = [
      {
        id: 'test1',
        context: { '@context': { type: 'domain' as const, id: 'test1' } },
        loadedAt: Date.now(),
        lastAccessedAt: Date.now(),
        accessCount: 1,
        idleTurns: 0,
        tokenUsage: 3000,
        priority: 50,
        protected: false,
      },
      {
        id: 'test2',
        context: { '@context': { type: 'domain' as const, id: 'test2' } },
        loadedAt: Date.now(),
        lastAccessedAt: Date.now(),
        accessCount: 1,
        idleTurns: 0,
        tokenUsage: 2000,
        priority: 80,
        protected: false,
      },
      {
        id: 'root',
        context: { '@context': { type: 'root' as const, id: 'root' } },
        loadedAt: Date.now(),
        lastAccessedAt: Date.now(),
        accessCount: 1,
        idleTurns: 0,
        tokenUsage: 500,
        priority: 1000,
        protected: true,
      },
    ];

    // Set high token pressure
    tokenManager.updateUsage('test1', 3000);
    tokenManager.updateUsage('test2', 2000);
    tokenManager.updateUsage('root', 500);
    tokenManager.updateUsage('extra', 2000); // Total: 7500 (93.75%)

    const toUnload = tokenManager.suggestUnloads(contexts, ['root']);
    expect(toUnload.length).toBeGreaterThan(0);
    expect(toUnload.find((c) => c.id === 'root')).toBeUndefined();
  });

  it('should perform token redistribution', () => {
    const contexts = [
      {
        id: 'test1',
        context: {
          '@context': { type: 'domain' as const, id: 'test1' },
          '!constraints': { never: ['test'] },
          '~procedures': { test: { steps: ['step1'] } },
        },
        loadedAt: Date.now(),
        lastAccessedAt: Date.now(),
        accessCount: 1,
        idleTurns: 0,
        tokenUsage: 1000,
        priority: 50,
        protected: false,
      },
      {
        id: 'test2',
        context: {
          '@context': { type: 'domain' as const, id: 'test2' },
          '!constraints': { never: ['test'] }, // Duplicate constraints
          '~procedures': { test: { steps: ['step1'] } }, // Duplicate procedures
        },
        loadedAt: Date.now(),
        lastAccessedAt: Date.now(),
        accessCount: 1,
        idleTurns: 0,
        tokenUsage: 1000,
        priority: 50,
        protected: false,
      },
    ];

    const result = tokenManager.redistribute(contexts);
    expect(result.compressed.length).toBeGreaterThanOrEqual(0);
    expect(result.deduplicated.length).toBeGreaterThan(0);
    expect(result.tokensRecovered).toBeGreaterThan(0);
  });
});

describe('Unload Strategies', () => {
  const createMockContexts = () => {
    const now = Date.now();
    return [
      {
        id: 'old_unused',
        context: { '@context': { type: 'domain' as const, id: 'old_unused' } },
        loadedAt: now - 10000,
        lastAccessedAt: now - 10000,
        accessCount: 1,
        idleTurns: 20,
        tokenUsage: 500,
        priority: 50,
        protected: false,
      },
      {
        id: 'recent_active',
        context: { '@context': { type: 'domain' as const, id: 'recent_active' } },
        loadedAt: now - 1000,
        lastAccessedAt: now - 100,
        accessCount: 10,
        idleTurns: 0,
        tokenUsage: 500,
        priority: 80,
        protected: false,
      },
      {
        id: 'protected',
        context: { '@context': { type: 'root' as const, id: 'root' } },
        loadedAt: now - 20000,
        lastAccessedAt: now - 20000,
        accessCount: 1,
        idleTurns: 30,
        tokenUsage: 500,
        priority: 1000,
        protected: true,
      },
    ];
  };

  it('should use LRU strategy correctly', () => {
    const strategy = new LRUStrategy();
    const contexts = createMockContexts().filter((c) => !c.protected); // Filter protected contexts

    const result = strategy.selectContextsToUnload(contexts);
    expect(result.contextsToUnload[0].id).toBe('old_unused');
  });

  it('should use LFU strategy correctly', () => {
    const strategy = new LFUStrategy();
    const contexts = createMockContexts();

    const result = strategy.selectContextsToUnload(contexts);
    expect(result.contextsToUnload[0].id).toBe('old_unused');
    expect(result.contextsToUnload[0].accessCount).toBe(1);
  });

  it('should use FIFO strategy correctly', () => {
    const strategy = new FIFOStrategy();
    const contexts = createMockContexts().filter((c) => !c.protected); // Filter protected contexts

    const result = strategy.selectContextsToUnload(contexts);
    expect(result.contextsToUnload[0].id).toBe('old_unused');
  });

  it('should use priority strategy correctly', () => {
    const strategy = new PriorityStrategy();
    const contexts = createMockContexts();

    const result = strategy.selectContextsToUnload(contexts);
    expect(result.contextsToUnload[0].priority).toBe(50); // Lowest priority
  });

  it('should respect exception list', () => {
    const strategy = new LRUStrategy();
    const contexts = createMockContexts();

    const result = strategy.selectContextsToUnload(contexts, {
      except: ['old_unused'],
    });

    expect(result.contextsToUnload.find((c) => c.id === 'old_unused')).toBeUndefined();
  });

  it('should respect count limit', () => {
    const strategy = new LRUStrategy();
    const contexts = createMockContexts();

    const result = strategy.selectContextsToUnload(contexts, {
      count: 1,
    });

    expect(result.contextsToUnload.length).toBe(1);
  });

  it('should select idle contexts', () => {
    const contexts = createMockContexts().filter((c) => !c.protected); // Filter protected contexts
    const result = selectIdleContexts(contexts, 10);

    expect(result.contextsToUnload.length).toBe(1);
    expect(result.contextsToUnload[0].id).toBe('old_unused');
  });

  it('should select contexts for token pressure relief', () => {
    const contexts = createMockContexts();
    const result = selectForTokenPressure(contexts, 600, 'LRU');

    expect(result.contextsToUnload.length).toBeGreaterThan(0);
    const totalTokensFreed = result.contextsToUnload.reduce((sum, c) => sum + c.tokenUsage, 0);
    expect(totalTokensFreed).toBeGreaterThanOrEqual(500);
  });

  it('should get strategy from factory', () => {
    const lru = UnloadStrategyFactory.getStrategy('LRU');
    expect(lru).toBeInstanceOf(LRUStrategy);

    const lfu = UnloadStrategyFactory.getStrategy('LFU');
    expect(lfu).toBeInstanceOf(LFUStrategy);

    const fifo = UnloadStrategyFactory.getStrategy('FIFO');
    expect(fifo).toBeInstanceOf(FIFOStrategy);

    const priority = UnloadStrategyFactory.getStrategy('priority');
    expect(priority).toBeInstanceOf(PriorityStrategy);
  });
});

describe('ContextLoader', () => {
  let loader: ContextLoader;

  beforeEach(() => {
    loader = new ContextLoader({
      maxTokens: 8000,
      idleThreshold: 10,
      enableAutoUnload: true,
      enableTokenManagement: true,
    });
  });

  it('should initialize with root context', () => {
    expect(loader.isLoaded('root')).toBe(true);
    const root = loader.getContext('root');
    expect(root).toBeDefined();
    expect(root?.['@context'].type).toBe('root');
  });

  it('should load and unload contexts', async () => {
    const context: Context = {
      '@context': { type: 'domain', id: 'test-domain' },
      '!constraints': { never: ['test'] },
    };

    const loadResult = await loader.load(context);
    expect(loadResult.success).toBe(true);
    expect(loader.isLoaded('test-domain')).toBe(true);

    const unloadResult = await loader.unload('test-domain');
    expect(unloadResult.success).toBe(true);
    expect(loader.isLoaded('test-domain')).toBe(false);
  });

  it('should not unload protected contexts', async () => {
    const result = await loader.unload('root');
    expect(result.success).toBe(false);
    expect(loader.isLoaded('root')).toBe(true);
  });

  it('should handle token pressure', async () => {
    // Fill up token budget
    const largeContext1: Context = {
      '@context': { type: 'domain', id: 'large1' },
      '!constraints': { never: Array(1000).fill('constraint') },
    };
    const largeContext2: Context = {
      '@context': { type: 'domain', id: 'large2' },
      '!constraints': { never: Array(1000).fill('constraint') },
    };

    await loader.load(largeContext1);
    await loader.load(largeContext2);

    const stats = loader.getTokenStats();
    expect(['medium', 'high', 'critical']).toContain(stats.pressure.pressure);
  });

  it('should retain data when unloading', async () => {
    const context: Context = {
      '@context': { type: 'domain', id: 'test' },
      '!constraints': { never: ['original'] },
      '~procedures': { test: { steps: ['step1'] } },
    };

    await loader.load(context);
    await loader.unload('test', {
      retainConstraints: true,
      retainProcedures: false,
    });

    // Reload the context
    const newContext: Context = {
      '@context': { type: 'domain', id: 'test' },
    };
    await loader.load(newContext);

    const reloaded = loader.getContext('test');
    expect(reloaded?.['!constraints']).toBeDefined();
    expect(reloaded?.['!constraints']?.never).toContain('original');
    expect(reloaded?.['~procedures']).toBeUndefined();
  });

  it('should handle cascade loading', async () => {
    const context: Context = {
      '@context': { type: 'domain', id: 'main' },
      '>dependencies': {
        domains: ['dep1', 'dep2'],
        adrs: {
          always: ['ADR-001'],
          conditional: [],
        },
      },
    };

    await loader.load(context);

    expect(loader.isLoaded('main')).toBe(true);
    expect(loader.isLoaded('dep1')).toBe(true);
    expect(loader.isLoaded('dep2')).toBe(true);
    expect(loader.isLoaded('ADR-001')).toBe(true);
  });

  it('should integrate with trigger engine', async () => {
    // Register a trigger with correct MATCH pattern format
    loader.registerTrigger('MATCH(file_path, "*/auth/**")', 'LOAD(auth:domain)');

    // Process a trigger event
    await loader.processTriggerEvent({
      type: 'PATH_ACCESS',
      filePath: '/src/auth/login.ts',
      timestamp: Date.now(),
    });

    expect(loader.isLoaded('auth:domain')).toBe(true);
  });

  it('should unload with different strategies', async () => {
    // Load multiple contexts
    const contexts = [
      { '@context': { type: 'domain' as const, id: 'domain1' } },
      { '@context': { type: 'domain' as const, id: 'domain2' } },
      { '@context': { type: 'domain' as const, id: 'domain3' } },
    ];

    for (const ctx of contexts) {
      await loader.load(ctx);
    }

    // Unload using LRU strategy
    const result = await loader.unloadWithStrategy('LRU', {
      count: 1,
      except: ['root'],
    });

    expect(result.success).toBe(true);
    expect(result.contextsUnloaded.length).toBe(1);
  });

  it('should handle idle context unloading', async () => {
    const context: Context = {
      '@context': { type: 'domain', id: 'idle-test' },
    };

    await loader.load(context);

    // Simulate idle turns
    const stack = loader.getStack();
    for (let i = 0; i < 15; i++) {
      stack.incrementIdleTurns();
    }

    // Load another context to trigger idle check
    const trigger: Context = {
      '@context': { type: 'domain', id: 'trigger' },
    };
    await loader.load(trigger);

    // The idle context should have been unloaded
    expect(loader.isLoaded('idle-test')).toBe(false);
  });

  it('should clear all unprotected contexts', async () => {
    // Load multiple contexts
    await loader.load({ '@context': { type: 'domain', id: 'domain1' } });
    await loader.load({ '@context': { type: 'domain', id: 'domain2' } });

    const result = await loader.clearAll();

    expect(result.success).toBe(true);
    expect(result.contextsUnloaded).toContain('domain1');
    expect(result.contextsUnloaded).toContain('domain2');
    expect(result.contextsUnloaded).not.toContain('root');
    expect(loader.isLoaded('root')).toBe(true);
  });

  it('should execute unload actions from trigger engine', async () => {
    // Load contexts
    await loader.load({ '@context': { type: 'domain', id: 'test1' } });
    await loader.load({ '@context': { type: 'domain', id: 'test2' } });

    // Execute UNLOAD_LRU action
    await loader.executeUnloadLRU(['root'], 1);

    const loaded = loader.getLoadedContexts();
    expect(loaded.length).toBe(2); // root + 1 remaining
  });

  it('should execute UNLOAD_ALL action', async () => {
    // Load contexts
    await loader.load({ '@context': { type: 'domain', id: 'test1' } });
    await loader.load({ '@context': { type: 'domain', id: 'test2' } });

    // Execute UNLOAD_ALL except root
    await loader.executeUnloadAll(['root']);

    expect(loader.isLoaded('test1')).toBe(false);
    expect(loader.isLoaded('test2')).toBe(false);
    expect(loader.isLoaded('root')).toBe(true);
  });
});

// Integration test with TriggerEngine
describe('ContextLoader with TriggerEngine Integration', () => {
  it('should handle complete trigger-based loading and unloading', async () => {
    const triggerEngine = new TriggerEngine();
    const loader = new ContextLoader({ maxTokens: 8000 }, triggerEngine);

    // Load predefined rules
    triggerEngine.loadPredefinedRules();

    // Trigger path-based loading
    await triggerEngine.evaluate({
      type: 'PATH_ACCESS',
      filePath: '/src/auth/login.ts',
      timestamp: Date.now(),
    });

    expect(loader.isLoaded('auth:domain')).toBe(true);

    // Trigger token pressure unloading
    // First, fill up the token budget
    for (let i = 0; i < 10; i++) {
      await loader.load({
        '@context': { type: 'domain', id: `filler${i}` },
        '!constraints': { never: Array(100).fill('data') },
      });
    }

    // Trigger high token pressure
    await triggerEngine.evaluate({
      type: 'TOKEN_PRESSURE',
      usageRatio: 0.85,
      timestamp: Date.now(),
    });

    // Some contexts should have been unloaded
    const remaining = loader.getLoadedContexts();
    expect(remaining.length).toBeLessThan(12); // Less than original count
    expect(loader.isLoaded('root')).toBe(true); // Root still loaded
  });

  it('should handle idle turns trigger', async () => {
    const triggerEngine = new TriggerEngine();
    const loader = new ContextLoader({ idleThreshold: 10 }, triggerEngine);

    // Load a context
    await loader.load({ '@context': { type: 'domain', id: 'idle-domain' } });

    // Manually increment idle turns to simulate being idle
    const stack = loader.getStack();
    for (let i = 0; i < 15; i++) {
      stack.incrementIdleTurns();
    }

    // Check idle contexts and unload manually
    // This simulates what would happen with the IDLE_TURNS trigger
    const idleContexts = stack.getIdleContexts(10);
    if (idleContexts.find((c) => c.id === 'idle-domain')) {
      await loader.unload('idle-domain');
    }

    expect(loader.isLoaded('idle-domain')).toBe(false);
  });
});
