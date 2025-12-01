// Unload strategies for context management

import type { UnloadStrategy } from '../types';
import type { ContextMetadata } from './stack';

export interface UnloadStrategyOptions {
  except?: string[];
  count?: number;
  retainConstraints?: boolean;
  retainProcedures?: boolean;
}

export interface UnloadResult {
  contextsToUnload: ContextMetadata[];
  retainOptions?: {
    constraints: boolean;
    procedures: boolean;
  };
}

/**
 * Base class for unload strategies
 */
export abstract class BaseUnloadStrategy {
  protected name: UnloadStrategy;

  constructor(name: UnloadStrategy) {
    this.name = name;
  }

  abstract selectContextsToUnload(
    contexts: ContextMetadata[],
    options?: UnloadStrategyOptions
  ): UnloadResult;

  /**
   * Filter contexts based on exception list
   */
  protected filterExceptions(contexts: ContextMetadata[], except?: string[]): ContextMetadata[] {
    if (!except || except.length === 0) {
      return contexts;
    }
    return contexts.filter((m) => !except.includes(m.id));
  }

  /**
   * Limit the number of contexts to unload
   */
  protected limitCount(contexts: ContextMetadata[], count?: number): ContextMetadata[] {
    if (count && count > 0) {
      return contexts.slice(0, count);
    }
    return contexts;
  }

  /**
   * Apply filters and limits to the selection
   */
  protected applyOptions(
    contexts: ContextMetadata[],
    options?: UnloadStrategyOptions
  ): ContextMetadata[] {
    let result = this.filterExceptions(contexts, options?.except);
    result = this.limitCount(result, options?.count);
    return result;
  }

  getName(): UnloadStrategy {
    return this.name;
  }
}

/**
 * Least Recently Used (LRU) Strategy
 * Unloads contexts that haven't been accessed recently
 */
export class LRUStrategy extends BaseUnloadStrategy {
  constructor() {
    super('LRU');
  }

  selectContextsToUnload(
    contexts: ContextMetadata[],
    options?: UnloadStrategyOptions
  ): UnloadResult {
    // Sort by last access time (oldest first)
    const sorted = [...contexts].sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
    const selected = this.applyOptions(sorted, options);

    return {
      contextsToUnload: selected,
      retainOptions: {
        constraints: options?.retainConstraints ?? false,
        procedures: options?.retainProcedures ?? false,
      },
    };
  }
}

/**
 * Least Frequently Used (LFU) Strategy
 * Unloads contexts that have been accessed the least
 */
export class LFUStrategy extends BaseUnloadStrategy {
  constructor() {
    super('LFU');
  }

  selectContextsToUnload(
    contexts: ContextMetadata[],
    options?: UnloadStrategyOptions
  ): UnloadResult {
    // Sort by access count (least accessed first)
    const sorted = [...contexts].sort((a, b) => a.accessCount - b.accessCount);
    const selected = this.applyOptions(sorted, options);

    return {
      contextsToUnload: selected,
      retainOptions: {
        constraints: options?.retainConstraints ?? false,
        procedures: options?.retainProcedures ?? false,
      },
    };
  }
}

/**
 * First In First Out (FIFO) Strategy
 * Unloads contexts in the order they were loaded (oldest first)
 */
export class FIFOStrategy extends BaseUnloadStrategy {
  constructor() {
    super('FIFO');
  }

  selectContextsToUnload(
    contexts: ContextMetadata[],
    options?: UnloadStrategyOptions
  ): UnloadResult {
    // Sort by load time (oldest first)
    const sorted = [...contexts].sort((a, b) => a.loadedAt - b.loadedAt);
    const selected = this.applyOptions(sorted, options);

    return {
      contextsToUnload: selected,
      retainOptions: {
        constraints: options?.retainConstraints ?? false,
        procedures: options?.retainProcedures ?? false,
      },
    };
  }
}

/**
 * Priority-based Strategy
 * Unloads contexts with lowest priority first
 */
export class PriorityStrategy extends BaseUnloadStrategy {
  constructor() {
    super('priority');
  }

  selectContextsToUnload(
    contexts: ContextMetadata[],
    options?: UnloadStrategyOptions
  ): UnloadResult {
    // Sort by priority (lowest priority first)
    const sorted = [...contexts].sort((a, b) => a.priority - b.priority);
    const selected = this.applyOptions(sorted, options);

    return {
      contextsToUnload: selected,
      retainOptions: {
        constraints: options?.retainConstraints ?? false,
        procedures: options?.retainProcedures ?? false,
      },
    };
  }
}

/**
 * Composite Strategy that combines multiple factors
 */
export class CompositeStrategy extends BaseUnloadStrategy {
  constructor() {
    super('LRU'); // Default to LRU as base
  }

  selectContextsToUnload(
    contexts: ContextMetadata[],
    options?: UnloadStrategyOptions
  ): UnloadResult {
    // Score each context based on multiple factors
    const scored = contexts.map((context) => ({
      context,
      score: this.calculateScore(context),
    }));

    // Sort by score (lowest score = most likely to unload)
    scored.sort((a, b) => a.score - b.score);

    const selected = this.applyOptions(
      scored.map((s) => s.context),
      options
    );

    return {
      contextsToUnload: selected,
      retainOptions: {
        constraints: options?.retainConstraints ?? false,
        procedures: options?.retainProcedures ?? false,
      },
    };
  }

  private calculateScore(context: ContextMetadata): number {
    const now = Date.now();

    // Factors to consider:
    // 1. Recency (time since last access)
    const recencyScore = 1 / (now - context.lastAccessedAt + 1);

    // 2. Frequency (access count)
    const frequencyScore = context.accessCount;

    // 3. Priority
    const priorityScore = context.priority;

    // 4. Idle turns (negative factor - more idle = lower score)
    const idleScore = -context.idleTurns * 10;

    // 5. Token usage (higher usage = slightly higher score to keep)
    const tokenScore = context.tokenUsage / 100;

    // Weighted combination
    return recencyScore * 1000 + frequencyScore * 100 + priorityScore * 10 + idleScore + tokenScore;
  }
}

/**
 * Factory to create strategy instances
 */
/* biome-ignore lint/complexity/noStaticOnlyClass: Static factory keeps a shared registry */
export class UnloadStrategyFactory {
  private static strategies: Map<UnloadStrategy, BaseUnloadStrategy> = new Map([
    ['LRU', new LRUStrategy()],
    ['LFU', new LFUStrategy()],
    ['FIFO', new FIFOStrategy()],
    ['priority', new PriorityStrategy()],
  ]);

  static getStrategy(type: UnloadStrategy): BaseUnloadStrategy {
    const strategy = UnloadStrategyFactory.strategies.get(type);
    if (!strategy) {
      // Default to LRU if unknown strategy
      const fallback = UnloadStrategyFactory.strategies.get('LRU');
      return fallback ? fallback : new LRUStrategy();
    }
    return strategy;
  }

  static createComposite(): CompositeStrategy {
    return new CompositeStrategy();
  }
}

/**
 * Helper function to select contexts for unloading based on idle turns
 */
export function selectIdleContexts(
  contexts: ContextMetadata[],
  idleThreshold: number,
  options?: UnloadStrategyOptions
): UnloadResult {
  const idleContexts = contexts.filter((c) => c.idleTurns > idleThreshold);

  // Apply exceptions and count limits
  let selected = idleContexts;
  if (options?.except) {
    selected = selected.filter((c) => !options.except?.includes(c.id));
  }
  if (options?.count) {
    selected = selected.slice(0, options.count);
  }

  return {
    contextsToUnload: selected,
    retainOptions: {
      constraints: options?.retainConstraints ?? false,
      procedures: options?.retainProcedures ?? false,
    },
  };
}

/**
 * Helper function to select contexts based on token pressure
 */
export function selectForTokenPressure(
  contexts: ContextMetadata[],
  targetTokensToFree: number,
  strategy: UnloadStrategy = 'LRU',
  options?: UnloadStrategyOptions
): UnloadResult {
  const strategyImpl = UnloadStrategyFactory.getStrategy(strategy);
  const sorted = strategyImpl.selectContextsToUnload(contexts, {
    ...options,
    count: undefined, // Don't limit by count initially
  });

  // Select contexts until we free enough tokens
  const selected: ContextMetadata[] = [];
  let tokensFreed = 0;

  for (const context of sorted.contextsToUnload) {
    if (tokensFreed >= targetTokensToFree) {
      break;
    }
    selected.push(context);
    tokensFreed += context.tokenUsage;
  }

  return {
    contextsToUnload: selected,
    retainOptions: sorted.retainOptions,
  };
}
