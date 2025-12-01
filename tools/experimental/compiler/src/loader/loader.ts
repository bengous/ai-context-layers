// Main context loader with trigger engine integration

import type { ActionExecutor } from '../triggers/actions';
import { TriggerEngine } from '../triggers/engine';
import type { TriggerEvent } from '../triggers/events';
import type { Context, UnloadStrategy } from '../types';
import { ContextStack } from './stack';
import { UnloadStrategyFactory, type UnloadStrategyOptions } from './strategies';
import { TokenManager } from './token-manager';

export interface LoaderOptions {
  maxTokens?: number;
  idleThreshold?: number;
  tokenPressureThreshold?: number;
  defaultStrategy?: UnloadStrategy;
  protectedContexts?: string[];
  enableAutoUnload?: boolean;
  enableTokenManagement?: boolean;
}

export interface LoadResult {
  success: boolean;
  contextId: string;
  tokensUsed: number;
  message?: string;
}

export interface UnloadResult {
  success: boolean;
  contextsUnloaded: string[];
  tokensFreed: number;
  retained?: {
    retainConstraints?: boolean;
    retainProcedures?: boolean;
  };
}

export class ContextLoader implements ActionExecutor {
  private stack: ContextStack;
  private tokenManager: TokenManager;
  private triggerEngine: TriggerEngine;
  private options: Required<LoaderOptions>;
  private loadedContexts: Map<string, Context> = new Map();
  private retainedData: Map<string, Partial<Context>> = new Map();

  constructor(options?: LoaderOptions, triggerEngine?: TriggerEngine) {
    this.stack = new ContextStack();
    this.tokenManager = new TokenManager(options?.maxTokens);
    this.triggerEngine = triggerEngine || new TriggerEngine();

    // Set this loader as the action executor for the trigger engine
    this.triggerEngine.setExecutor(this);

    this.options = {
      maxTokens: options?.maxTokens ?? 8000,
      idleThreshold: options?.idleThreshold ?? 10,
      tokenPressureThreshold: options?.tokenPressureThreshold ?? 0.8,
      defaultStrategy: options?.defaultStrategy ?? 'LRU',
      protectedContexts: options?.protectedContexts ?? ['root', 'security'],
      enableAutoUnload: options?.enableAutoUnload ?? true,
      enableTokenManagement: options?.enableTokenManagement ?? true,
    };

    // Initialize with root context if needed
    this.initializeRoot();
  }

  /**
   * Load a context into the stack
   */
  async load(context: Context): Promise<LoadResult> {
    const contextId = context['@context'].id;

    // Check if already loaded
    if (this.stack.has(contextId)) {
      this.stack.access(contextId);
      return {
        success: true,
        contextId,
        tokensUsed: this.tokenManager.getUsage(contextId),
        message: 'Context already loaded, access time updated',
      };
    }

    // Estimate token usage
    const estimatedTokens = this.tokenManager.estimateTokens(context);

    // Check token budget
    if (this.options.enableTokenManagement && !this.tokenManager.canAllocate(estimatedTokens)) {
      // Try to free up space
      if (this.options.enableAutoUnload) {
        const freed = await this.handleTokenPressure();
        if (freed < estimatedTokens) {
          return {
            success: false,
            contextId,
            tokensUsed: 0,
            message: `Insufficient token budget. Need ${estimatedTokens}, available: ${this.tokenManager.getAvailableTokens()}`,
          };
        }
      } else {
        return {
          success: false,
          contextId,
          tokensUsed: 0,
          message: `Token budget exceeded. Need ${estimatedTokens}, available: ${this.tokenManager.getAvailableTokens()}`,
        };
      }
    }

    // Check if we have retained data for this context
    if (this.retainedData.has(contextId)) {
      const retained = this.retainedData.get(contextId);
      if (retained) {
        // Merge retained data back into context
        if (retained['!constraints']) {
          context['!constraints'] = retained['!constraints'];
        }
        if (retained['~procedures']) {
          context['~procedures'] = retained['~procedures'];
        }
      }
      this.retainedData.delete(contextId);
    }

    // Add to stack
    const isProtected = this.options.protectedContexts.includes(contextId);
    this.stack.push(context, estimatedTokens, isProtected);
    this.loadedContexts.set(contextId, context);
    this.tokenManager.updateUsage(contextId, estimatedTokens);

    // Trigger cascade loading if defined
    await this.handleCascadeLoading(context);

    // Increment idle turns for other contexts
    this.stack.incrementIdleTurns(contextId);

    // Check for idle contexts
    if (this.options.enableAutoUnload) {
      await this.handleIdleContexts();
    }

    return {
      success: true,
      contextId,
      tokensUsed: estimatedTokens,
    };
  }

  /**
   * Unload a specific context
   */
  async unload(
    contextId: string,
    options?: { retainConstraints?: boolean; retainProcedures?: boolean }
  ): Promise<UnloadResult> {
    // Check if context exists
    const metadata = this.stack.find(contextId);
    if (!metadata) {
      return {
        success: false,
        contextsUnloaded: [],
        tokensFreed: 0,
      };
    }

    // Check if protected
    if (metadata.protected) {
      return {
        success: false,
        contextsUnloaded: [],
        tokensFreed: 0,
      };
    }

    // Retain data if requested
    if (options?.retainConstraints || options?.retainProcedures) {
      const context = this.loadedContexts.get(contextId);
      if (context) {
        const retained: Partial<Context> = {};
        if (options.retainConstraints && context['!constraints']) {
          retained['!constraints'] = context['!constraints'];
        }
        if (options.retainProcedures && context['~procedures']) {
          retained['~procedures'] = context['~procedures'];
        }
        if (Object.keys(retained).length > 0) {
          this.retainedData.set(contextId, retained);
        }
      }
    }

    // Remove from stack
    const removed = this.stack.remove(contextId);
    if (removed) {
      const tokensFreed = metadata.tokenUsage;
      this.loadedContexts.delete(contextId);
      this.tokenManager.updateUsage(contextId, 0);

      return {
        success: true,
        contextsUnloaded: [contextId],
        tokensFreed,
        retained: options,
      };
    }

    return {
      success: false,
      contextsUnloaded: [],
      tokensFreed: 0,
    };
  }

  /**
   * Unload contexts using a specific strategy
   */
  async unloadWithStrategy(
    strategy: UnloadStrategy,
    options?: UnloadStrategyOptions
  ): Promise<UnloadResult> {
    const strategyImpl = UnloadStrategyFactory.getStrategy(strategy);
    const contexts = this.stack.getAll();
    const result = strategyImpl.selectContextsToUnload(contexts, options);

    const unloaded: string[] = [];
    let totalTokensFreed = 0;

    for (const context of result.contextsToUnload) {
      const unloadResult = await this.unload(context.id, {
        retainConstraints: result.retainOptions?.constraints,
        retainProcedures: result.retainOptions?.procedures,
      });
      if (unloadResult.success) {
        unloaded.push(...unloadResult.contextsUnloaded);
        totalTokensFreed += unloadResult.tokensFreed;
      }
    }

    return {
      success: unloaded.length > 0,
      contextsUnloaded: unloaded,
      tokensFreed: totalTokensFreed,
      retained: result.retainOptions
        ? {
            retainConstraints: result.retainOptions.constraints,
            retainProcedures: result.retainOptions.procedures,
          }
        : undefined,
    };
  }

  /**
   * Handle idle contexts that exceed the threshold
   */
  private async handleIdleContexts(): Promise<void> {
    const idleContexts = this.stack.getIdleContexts(this.options.idleThreshold);

    for (const context of idleContexts) {
      if (context.id !== 'root' && !context.protected) {
        await this.unload(context.id);
      }
    }
  }

  /**
   * Handle token pressure by unloading contexts
   */
  private async handleTokenPressure(): Promise<number> {
    const pressure = this.tokenManager.calculatePressure();

    if (pressure.pressure === 'high' || pressure.pressure === 'critical') {
      const contexts = this.stack.getAll();
      const toUnload = this.tokenManager.suggestUnloads(contexts, this.options.protectedContexts);

      let tokensFreed = 0;
      for (const context of toUnload) {
        const result = await this.unload(context.id);
        if (result.success) {
          tokensFreed += result.tokensFreed;
        }
      }

      // If still critical, try redistribution
      if (pressure.pressure === 'critical' && tokensFreed < pressure.tokensToFree) {
        const redistribution = this.tokenManager.redistribute(this.stack.getAll());
        tokensFreed += redistribution.tokensRecovered;
      }

      return tokensFreed;
    }

    return 0;
  }

  /**
   * Handle cascade loading for a context
   */
  private async handleCascadeLoading(context: Context): Promise<void> {
    // Check for dependencies that should be loaded
    if (context['>dependencies']) {
      const deps = context['>dependencies'];

      // Load required domains
      if (deps.domains) {
        for (const domainId of deps.domains) {
          // Create a minimal context for the domain
          const domainContext: Context = {
            '@context': {
              type: 'domain',
              id: domainId,
            },
          };
          await this.load(domainContext);
        }
      }

      // Load always-required ADRs
      if (deps.adrs?.always) {
        for (const adrId of deps.adrs.always) {
          const adrContext: Context = {
            '@context': {
              type: 'adr',
              id: adrId,
            },
          };
          await this.load(adrContext);
        }
      }
    }
  }

  /**
   * Initialize root context
   */
  private initializeRoot(): void {
    const rootContext: Context = {
      '@context': {
        type: 'root',
        id: 'root',
        precedence: 1000,
      },
      '!constraints': {
        never: ['modify DB without migration', 'expose secrets'],
        always: ['validate inputs', 'handle errors'],
      },
    };

    this.stack.push(rootContext, this.tokenManager.getAllocationForType('root'), true);
    this.loadedContexts.set('root', rootContext);
    this.tokenManager.updateUsage('root', this.tokenManager.getAllocationForType('root'));
  }

  // ActionExecutor implementation

  async executeLoad(contextId: string, contextType?: string): Promise<void> {
    const type = (contextType as 'domain' | 'adr' | 'feature') || 'domain';
    const context: Context = {
      '@context': {
        type,
        id: contextId,
      },
    };
    await this.load(context);
  }

  async executeUnload(contextId: string): Promise<void> {
    await this.unload(contextId);
  }

  async executeUnloadLRU(except?: string[], count?: number): Promise<void> {
    await this.unloadWithStrategy('LRU', { except, count });
  }

  async executeUnloadAll(except?: string[]): Promise<void> {
    const contexts = this.stack.getAll();
    const toUnload = contexts.filter((c) => {
      if (c.protected) {
        return false;
      }
      if (except?.includes(c.id)) {
        return false;
      }
      return true;
    });

    for (const context of toUnload) {
      await this.unload(context.id);
    }
  }

  // Public API methods

  /**
   * Get all loaded contexts
   */
  getLoadedContexts(): Context[] {
    return Array.from(this.loadedContexts.values());
  }

  /**
   * Get context by ID
   */
  getContext(id: string): Context | undefined {
    return this.loadedContexts.get(id);
  }

  /**
   * Check if a context is loaded
   */
  isLoaded(id: string): boolean {
    return this.stack.has(id);
  }

  /**
   * Get stack size
   */
  getStackSize(): number {
    return this.stack.size();
  }

  /**
   * Get token usage statistics
   */
  getTokenStats() {
    return this.tokenManager.getStatistics();
  }

  /**
   * Process a trigger event
   */
  async processTriggerEvent(event: TriggerEvent | string): Promise<void> {
    await this.triggerEngine.evaluate(event);
  }

  /**
   * Register a trigger rule
   */
  registerTrigger(pattern: string, action: string): string {
    return this.triggerEngine.register(pattern, action);
  }

  /**
   * Clear all non-protected contexts
   */
  async clearAll(): Promise<UnloadResult> {
    const removed = this.stack.clearUnprotected();
    let tokensFreed = 0;
    const unloaded: string[] = [];

    for (const metadata of removed) {
      this.loadedContexts.delete(metadata.id);
      this.tokenManager.updateUsage(metadata.id, 0);
      tokensFreed += metadata.tokenUsage;
      unloaded.push(metadata.id);
    }

    return {
      success: true,
      contextsUnloaded: unloaded,
      tokensFreed,
    };
  }

  /**
   * Get the context stack (for testing/debugging)
   */
  getStack(): ContextStack {
    return this.stack;
  }

  /**
   * Get the token manager (for testing/debugging)
   */
  getTokenManager(): TokenManager {
    return this.tokenManager;
  }

  /**
   * Get the trigger engine (for testing/debugging)
   */
  getTriggerEngine(): TriggerEngine {
    return this.triggerEngine;
  }
}
