// Main trigger engine implementation

import type { ActionExecutor, TriggerAction } from './actions';
import { executeAction, parseActionString, sortActionsByPriority } from './actions';
import type { EventType, TriggerEvent } from './events';
import { type MatchPattern, PatternMatcher, parseMatchExpression } from './matcher';

export interface TriggerRule {
  id: string;
  eventType: EventType;
  pattern: MatchPattern;
  action: TriggerAction | TriggerAction[];
  priority?: number;
  enabled?: boolean;
}

export interface TriggerEngineOptions {
  executor?: ActionExecutor;
  maxRulesPerEvent?: number;
  enableCascading?: boolean;
  performanceLogging?: boolean;
}

export interface TriggerEngineStats {
  totalRules: number;
  totalEvents: number;
  totalMatches: number;
  averageMatchTime: number;
  lastMatchTime: number;
}

// Default action executor (for testing/logging)
class DefaultActionExecutor implements ActionExecutor {
  private loadedContexts = new Set<string>();

  async executeLoad(contextId: string): Promise<void> {
    this.loadedContexts.add(contextId);
  }

  async executeUnload(contextId: string): Promise<void> {
    this.loadedContexts.delete(contextId);
  }

  async executeUnloadLRU(_except?: string[], _count?: number): Promise<void> {}

  async executeUnloadAll(_except?: string[]): Promise<void> {}

  getLoadedContexts(): Set<string> {
    return new Set(this.loadedContexts);
  }
}

export class TriggerEngine {
  private rules: Map<string, TriggerRule> = new Map();
  private matcher: PatternMatcher = new PatternMatcher();
  private executor: ActionExecutor;
  private options: TriggerEngineOptions;
  private stats: TriggerEngineStats = {
    totalRules: 0,
    totalEvents: 0,
    totalMatches: 0,
    averageMatchTime: 0,
    lastMatchTime: 0,
  };
  private matchTimes: number[] = [];

  constructor(options: TriggerEngineOptions = {}) {
    this.options = {
      maxRulesPerEvent: 100,
      enableCascading: true,
      performanceLogging: false,
      ...options,
    };
    this.executor = options.executor || new DefaultActionExecutor();
  }

  // Register a trigger rule with pattern and action
  register(
    pattern: string | MatchPattern,
    action: string | TriggerAction | TriggerAction[] | (() => void)
  ): string {
    const ruleId = this.generateRuleId();

    // Parse pattern if it's a string
    let matchPattern: MatchPattern;
    if (typeof pattern === 'string') {
      const parsed = parseMatchExpression(pattern);
      if (!parsed) {
        throw new Error(`Invalid pattern expression: ${pattern}`);
      }
      matchPattern = parsed;
    } else {
      matchPattern = pattern;
    }

    // Parse action if it's a string
    let triggerAction: TriggerAction | TriggerAction[];
    if (typeof action === 'string') {
      triggerAction = parseActionString(action);
    } else if (typeof action === 'function') {
      triggerAction = { type: 'LOAD', priority: 50, execute: action } as any;
    } else {
      triggerAction = action;
    }

    const rule: TriggerRule = {
      id: ruleId,
      eventType: matchPattern.type,
      pattern: matchPattern,
      action: triggerAction,
      enabled: true,
    };

    this.rules.set(ruleId, rule);
    this.matcher.registerPattern(ruleId, matchPattern);
    this.stats.totalRules++;

    return ruleId;
  }

  // Evaluate an event against all registered patterns
  async evaluate(event: TriggerEvent | string): Promise<void> {
    const startTime = performance.now();
    this.stats.totalEvents++;

    // Handle string events (for backward compatibility)
    if (typeof event === 'string') {
      // Try to parse as a simple path access
      const ev: TriggerEvent = {
        type: 'PATH_ACCESS' as EventType,
        filePath: event,
        timestamp: Date.now(),
      } as TriggerEvent;
      // Reassign local reference for matching
      // biome-ignore lint/style/noParameterAssign: intentional local normalization of input
      event = ev;
    }

    // Match event against patterns
    const matches = this.matcher.match(event);
    this.stats.totalMatches += matches.length;

    // Collect all actions from matched rules
    const actions: TriggerAction[] = [];
    let matchCount = 0;

    for (const match of matches) {
      if (matchCount >= (this.options.maxRulesPerEvent || 100)) {
        break;
      }

      // Find the rule that generated this match
      for (const [, rule] of this.rules) {
        if (rule.pattern === match.pattern && rule.enabled) {
          const ruleActions = Array.isArray(rule.action) ? rule.action : [rule.action];
          actions.push(...ruleActions);
          matchCount++;
          break;
        }
      }
    }

    // Sort actions by priority and execute
    const sortedActions = sortActionsByPriority(actions);
    for (const action of sortedActions) {
      await executeAction(action, this.executor);
    }

    // Update performance stats
    const endTime = performance.now();
    const matchTime = endTime - startTime;
    this.matchTimes.push(matchTime);
    this.stats.lastMatchTime = matchTime;
    this.stats.averageMatchTime =
      this.matchTimes.reduce((a, b) => a + b, 0) / this.matchTimes.length;

    if (this.options.performanceLogging) {
    }
  }

  // Enable or disable a rule
  setRuleEnabled(ruleId: string, enabled: boolean): void {
    const rule = this.rules.get(ruleId);
    if (rule) {
      rule.enabled = enabled;
    }
  }

  // Remove a rule
  unregister(ruleId: string): boolean {
    const deleted = this.rules.delete(ruleId);
    if (deleted) {
      this.stats.totalRules--;
    }
    return deleted;
  }

  // Clear all rules
  clear(): void {
    this.rules.clear();
    this.matcher.clear();
    this.stats.totalRules = 0;
  }

  // Get statistics
  getStats(): TriggerEngineStats {
    return { ...this.stats };
  }

  // Get all rules
  getRules(): TriggerRule[] {
    return Array.from(this.rules.values());
  }

  // Get executor (mainly for testing)
  getExecutor(): ActionExecutor {
    return this.executor;
  }

  // Set executor
  setExecutor(executor: ActionExecutor): void {
    this.executor = executor;
  }

  // Check if pattern matching is fast enough (<10ms requirement)
  isPerformanceAcceptable(): boolean {
    return this.stats.averageMatchTime < 10;
  }

  // Private: Generate unique rule ID
  private generateRuleId(): string {
    return `rule_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Load predefined rules from specification
  loadPredefinedRules(): void {
    // Path-based triggers
    this.register({ type: 'PATH_ACCESS' as EventType, pattern: '*/auth/**' }, 'LOAD(auth:domain)');
    this.register(
      { type: 'PATH_ACCESS' as EventType, pattern: '*/media/**' },
      'LOAD(media:domain)'
    );
    this.register(
      { type: 'PATH_ACCESS' as EventType, pattern: '*/admin/**' },
      'LOAD(admin:domain)'
    );
    this.register(
      { type: 'PATH_ACCESS' as EventType, pattern: '*/api/trpc/**' },
      'LOAD(api:domain)'
    );
    this.register(
      { type: 'PATH_ACCESS' as EventType, pattern: '*/db/**' },
      'LOAD(database:domain)'
    );
    this.register(
      { type: 'PATH_ACCESS' as EventType, pattern: '**/test/**' },
      'LOAD(testing:domain)'
    );
    this.register(
      { type: 'PATH_ACCESS' as EventType, pattern: '*.test.*' },
      'LOAD(testing:domain)'
    );
    this.register(
      { type: 'PATH_ACCESS' as EventType, pattern: '**/e2e/**' },
      'LOAD(playwright:domain)'
    );

    // Import detection triggers
    this.register(
      { type: 'IMPORT_DETECTED' as EventType, pattern: 'drizzle-orm' },
      'LOAD(database:domain)'
    );
    this.register(
      { type: 'IMPORT_DETECTED' as EventType, pattern: '@auth/*' },
      'LOAD(auth:domain)'
    );
    this.register(
      { type: 'IMPORT_DETECTED' as EventType, pattern: 'jsonwebtoken' },
      'LOAD(auth:domain) + LOAD(ADR-0005-jwt)'
    );
    this.register(
      { type: 'IMPORT_DETECTED' as EventType, pattern: 'bcrypt*' },
      'LOAD(auth:domain) + LOAD(security:domain)'
    );
    this.register({ type: 'IMPORT_DETECTED' as EventType, pattern: 'sharp' }, 'LOAD(media:domain)');
    this.register(
      { type: 'IMPORT_DETECTED' as EventType, pattern: 'multer' },
      'LOAD(media:domain)'
    );
    this.register(
      { type: 'IMPORT_DETECTED' as EventType, pattern: '@aws-sdk/s3' },
      'LOAD(media:domain) + LOAD(storage:domain)'
    );
    this.register(
      { type: 'IMPORT_DETECTED' as EventType, pattern: 'playwright' },
      'LOAD(testing:domain) + LOAD(playwright:domain)'
    );
    this.register(
      { type: 'IMPORT_DETECTED' as EventType, pattern: 'next-intl' },
      'LOAD(i18n:domain) + LOAD(ADR-0011-i18n)'
    );
    this.register({ type: 'IMPORT_DETECTED' as EventType, pattern: '@trpc/*' }, 'LOAD(api:domain)');

    // Function call triggers
    this.register(
      { type: 'FUNCTION_CALL' as EventType, pattern: 'uploadFile' },
      'LOAD(media:domain)'
    );
    this.register(
      { type: 'FUNCTION_CALL' as EventType, pattern: 'verifyToken' },
      'LOAD(auth:domain)'
    );
    this.register(
      { type: 'FUNCTION_CALL' as EventType, pattern: 'db.select' },
      'LOAD(database:domain)'
    );
    this.register(
      { type: 'FUNCTION_CALL' as EventType, pattern: 'db.insert' },
      'LOAD(database:domain)'
    );
    this.register(
      { type: 'FUNCTION_CALL' as EventType, pattern: 'db.update' },
      'LOAD(database:domain)'
    );
    this.register(
      { type: 'FUNCTION_CALL' as EventType, pattern: 'db.delete' },
      'LOAD(database:domain)'
    );

    // Keyword triggers (with count conditions)
    this.register(
      {
        type: 'KEYWORD_COUNT' as EventType,
        pattern: 'authentication',
        conditions: { count: 3 },
      },
      'LOAD(auth:domain)'
    );
    this.register(
      {
        type: 'KEYWORD_COUNT' as EventType,
        pattern: 'upload',
        conditions: { count: 3 },
      },
      'LOAD(media:domain)'
    );
    this.register(
      {
        type: 'KEYWORD_COUNT' as EventType,
        pattern: 'test',
        conditions: { count: 5 },
      },
      'LOAD(testing:domain)'
    );
    this.register(
      {
        type: 'KEYWORD_COUNT' as EventType,
        pattern: 'migration',
        conditions: { count: 2 },
      },
      'LOAD(database:domain)'
    );

    // Token pressure triggers
    this.register(
      {
        type: 'TOKEN_PRESSURE' as EventType,
        pattern: '0.8',
        conditions: { threshold: 0.8 },
      },
      'UNLOAD_LRU(EXCEPT[root, current_working])'
    );
    this.register(
      {
        type: 'TOKEN_PRESSURE' as EventType,
        pattern: '0.9',
        conditions: { threshold: 0.9 },
      },
      'UNLOAD_ALL(EXCEPT[root])'
    );

    // Idle turns trigger
    this.register(
      {
        type: 'IDLE_TURNS' as EventType,
        pattern: (event: TriggerEvent) => {
          const e = event as { turns?: number; contextId?: string };
          return e.turns > 10 && e.contextId !== 'root';
        },
      },
      'UNLOAD(context)'
    );
  }

  /**
   * Process an event and return actions to execute
   * This is the main method for integration with DCLCompiler
   */
  async processEvent(event: TriggerEvent): Promise<TriggerAction[]> {
    const startTime = performance.now();
    this.stats.totalEvents++;

    // Match event against patterns
    const matches = this.matcher.match(event);
    this.stats.totalMatches += matches.length;

    // Collect all actions from matched rules
    const actions: TriggerAction[] = [];
    let matchCount = 0;

    for (const match of matches) {
      if (matchCount >= (this.options.maxRulesPerEvent || 100)) {
        break;
      }

      // Find the rule that generated this match
      for (const [, rule] of this.rules) {
        if (rule.pattern === match.pattern && rule.enabled) {
          if (Array.isArray(rule.action)) {
            actions.push(...rule.action);
          } else {
            actions.push(rule.action);
          }
          matchCount++;
          break;
        }
      }
    }

    // Sort actions by priority
    const sortedActions = sortActionsByPriority(actions);

    // Update stats
    const endTime = performance.now();
    const matchTime = endTime - startTime;
    this.stats.lastMatchTime = matchTime;
    this.stats.averageMatchTime =
      (this.stats.averageMatchTime * (this.stats.totalEvents - 1) + matchTime) /
      this.stats.totalEvents;

    if (this.options.performanceLogging) {
    }

    return sortedActions;
  }
}

// Export a singleton instance for convenience
export const defaultTriggerEngine = new TriggerEngine();
