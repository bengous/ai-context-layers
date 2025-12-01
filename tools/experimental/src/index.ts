/**
 * Dynamic Context Language Compiler - Main Entry Point
 *
 * @status POC/WIP - Proof of Concept / Work in Progress
 * @note This is an experimental compiler for structured context definitions.
 *       Not ready for production use. Tests are disabled to avoid CI noise.
 *       Preserved for future development and research.
 *
 * Purpose: Transform structured context definitions into optimized AI prompts
 * using EBNF grammar, Zod validation, and token optimization strategies.
 */

export { ContextCompiler } from './compiler';
export type { DCLConfig } from './config';
export { ConfigManager, getConfig, resetConfig, setConfig } from './config';
export { ContextLoader } from './loader';
export { ContextMerger } from './merger';
export { OptimizationMetrics, Optimizer } from './optimizer';
export { ContextParser } from './parser';
export { TriggerEngine } from './triggers';
export * from './types';
export { ContextSchema, ContextValidator } from './validator';

import { ContextCompiler } from './compiler';
import { ConfigManager, type DCLConfig, type OptimizationConfig } from './config';
import { ContextLoader, type LoaderOptions } from './loader';
import { ContextMerger } from './merger';
import { type OptimizationMetrics, Optimizer } from './optimizer';
// Import all modules for the main compiler
import { ContextParser } from './parser';
import { TriggerEngine } from './triggers';
import type { CompilationTarget, TriggerEvent } from './types';
import { ContextValidator } from './validator';

/**
 * Main DCL Compiler orchestrating all phases
 */
export class DCLCompiler {
  private parser: ContextParser;
  private validator: ContextValidator;
  private compiler: ContextCompiler;
  private optimizer: Optimizer;
  private triggerEngine: TriggerEngine;
  private loader: ContextLoader | null = null;
  private merger: ContextMerger;
  private config: ConfigManager;

  constructor(options?: {
    enableOptimization?: boolean;
    optimizationLevel?: 'basic' | 'aggressive' | 'balanced' | 'conservative';
    loaderOptions?: LoaderOptions;
    config?: Partial<DCLConfig>;
  }) {
    // Build config from legacy options and new config
    const configOverrides: Partial<DCLConfig> = options?.config || {};

    // Map legacy options to new config format
    const overrides = configOverrides as { optimization?: Partial<OptimizationConfig> };
    if (options?.enableOptimization !== undefined) {
      overrides.optimization = {
        ...(overrides.optimization ?? {}),
        enabled: options.enableOptimization,
      };
    }
    if (options?.optimizationLevel) {
      const modeMap: Record<string, 'aggressive' | 'balanced' | 'conservative'> = {
        basic: 'conservative',
        aggressive: 'aggressive',
        balanced: 'balanced',
        conservative: 'conservative',
      };
      overrides.optimization = {
        ...(overrides.optimization ?? {}),
        mode: modeMap[options.optimizationLevel] || 'balanced',
      };
    }

    // Initialize configuration
    this.config = new ConfigManager(configOverrides);
    const config = this.config.getConfig();

    this.parser = new ContextParser();
    this.validator = new ContextValidator();
    this.compiler = new ContextCompiler();

    // Use configuration for optimizer
    this.optimizer = new Optimizer({
      dedup: config.optimization.deduplication.enabled
        ? {
            mergeThreshold: config.optimization.deduplication.mergeThreshold,
            referenceStyle:
              config.optimization.deduplication.referenceStyle === 'as_mentioned'
                ? 'as_above'
                : config.optimization.deduplication.referenceStyle,
          }
        : undefined,
      attention: config.optimization.attention.enabled
        ? {
            criticalRepetitions: config.optimization.attention.criticalRepetitions,
            edgeWindowSize: config.optimization.attention.edgeWindowSize,
            preserveStructure: config.optimization.attention.preserveStructure,
          }
        : undefined,
      mode: config.optimization.mode,
      targetReduction: config.optimization.targetReduction,
      preserveSemantics: config.optimization.preserveSemantics,
    });

    // Use configuration for trigger engine
    this.triggerEngine = new TriggerEngine({
      maxRulesPerEvent: config.triggers.maxRulesPerEvent,
      enableCascading: config.triggers.enableCascading,
      performanceLogging: config.triggers.performanceLogging,
    });

    // Use configuration for merger
    this.merger = new ContextMerger({
      respectPrecedence: config.merger.respectPrecedence,
      mergeStrategies: config.merger.mergeStrategies,
    });

    // Use configuration for loader if needed
    if (options?.loaderOptions || config.loader.enableAutoUnload) {
      // Map legacy loaderOptions to new format
      let loaderOpts: LoaderOptions;
      if (options?.loaderOptions) {
        const legacy = options.loaderOptions as Record<string, unknown>;
        loaderOpts = {
          maxTokens:
            (legacy.tokenLimit as number | undefined) ||
            (legacy.maxTokens as number | undefined) ||
            config.tokens.maxTokens,
          idleThreshold:
            (legacy.idleThreshold as number | undefined) || config.loader.idleThreshold,
          tokenPressureThreshold:
            (legacy.tokenPressureThreshold as number | undefined) ||
            config.loader.tokenPressureThreshold,
          defaultStrategy: (() => {
            const ds =
              (legacy.strategy as string | undefined) ||
              (legacy.defaultStrategy as string | undefined) ||
              config.loader.defaultStrategy;
            return ds === 'LRU' || ds === 'LFU' || ds === 'FIFO' || ds === 'priority'
              ? ds
              : config.loader.defaultStrategy;
          })(),
          protectedContexts:
            (legacy.protectedContexts as string[] | undefined) || config.loader.protectedContexts,
          enableAutoUnload:
            (legacy.enableAutoUnload as boolean | undefined) ?? config.loader.enableAutoUnload,
          enableTokenManagement:
            (legacy.enableTokenManagement as boolean | undefined) ??
            config.loader.enableTokenManagement,
        };
      } else {
        loaderOpts = {
          maxTokens: config.tokens.maxTokens,
          idleThreshold: config.loader.idleThreshold,
          tokenPressureThreshold: config.loader.tokenPressureThreshold,
          defaultStrategy: config.loader.defaultStrategy,
          protectedContexts: config.loader.protectedContexts,
          enableAutoUnload: config.loader.enableAutoUnload,
          enableTokenManagement: config.loader.enableTokenManagement,
        };
      }
      this.loader = new ContextLoader(loaderOpts, this.triggerEngine);
    }
  }

  /**
   * Complete compilation pipeline: YAML → AST → Context → Prompt → Optimized
   */
  compile(
    yaml: string,
    target: CompilationTarget = 'claude'
  ): {
    prompt: string;
    metrics?: OptimizationMetrics;
    warnings?: string[];
  } {
    const config = this.config.getConfig();
    const warnings: string[] = [];
    let context: any;
    let rawPrompt: string;
    let optimizedPrompt: string;

    try {
      // Phase 1: Parse YAML to AST
      const ast = this.parser.parse(yaml);

      // Phase 2: Validate AST to Context (throws on error if throwOnError is true)
      if (config.errorHandling.throwOnError) {
        context = this.validator.validateStrict(ast);
      } else {
        context = this.validator.validateStrict(ast);
      }
    } catch (error) {
      // Check if we should throw or handle gracefully
      if (config.errorHandling.throwOnError) {
        throw error;
      }

      // If parsing or validation fails, return a minimal fallback
      warnings.push(
        `Parse/validation error: ${error instanceof Error ? error.message : 'Unknown error'}`
      );

      // Try to extract basic content from YAML
      try {
        const lines = yaml.split('\n');
        const constraints = lines.filter((l) => l.includes('never') || l.includes('always'));
        rawPrompt =
          constraints.length > 0
            ? `CRITICAL: ${constraints.join('; ')}`
            : 'Context parsing failed. Please follow best practices.';
      } catch {
        rawPrompt = 'Context parsing failed. Please follow best practices.';
      }

      return {
        prompt: rawPrompt,
        warnings: config.errorHandling.enableWarnings ? warnings : undefined,
      };
    }

    try {
      // Phase 3: Compile Context to Prompt
      rawPrompt = this.compiler.compile(context, target);
    } catch (error) {
      warnings.push(
        `Compilation error: ${error instanceof Error ? error.message : 'Unknown error'}`
      );

      // Fallback: create basic prompt from context
      rawPrompt = this.createFallbackPrompt(context, target);
    }

    try {
      // Phase 4: Optimize the prompt
      optimizedPrompt = this.optimizer.optimize(rawPrompt);
    } catch (error) {
      warnings.push(
        `Optimization error: ${error instanceof Error ? error.message : 'Unknown error'}`
      );

      // Fallback: use raw prompt without optimization
      optimizedPrompt = rawPrompt;
    }

    const metrics = this.optimizer.getMetrics();

    return {
      prompt: optimizedPrompt,
      metrics: metrics ?? undefined,
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  }

  /**
   * Create a basic fallback prompt from context
   */
  private createFallbackPrompt(context: unknown, _target: CompilationTarget): string {
    const ctx = context as Record<string, unknown>;
    const parts: string[] = [];

    // Add header
    if (ctx['@context']) {
      const c = ctx['@context'] as { type?: string; id?: string };
      parts.push(`# Context: ${c.type}/${c.id}`);
    }

    // Add constraints
    if (ctx['!constraints']) {
      const cons = ctx['!constraints'] as { never?: string[]; always?: string[] };
      if (cons.never) {
        parts.push(`NEVER: ${cons.never.join(', ')}`);
      }
      if (cons.always) {
        parts.push(`ALWAYS: ${cons.always.join(', ')}`);
      }
    }

    // Add basic procedures
    if (ctx['~procedures']) {
      const procs = Object.keys(ctx['~procedures'] as Record<string, unknown>).join(', ');
      parts.push(`Procedures: ${procs}`);
    }

    return parts.join('\n');
  }

  /**
   * Compile with dynamic loader support
   */
  async compileWithLoader(
    yaml: string,
    target: CompilationTarget = 'claude',
    initialEvent?: TriggerEvent
  ): Promise<{
    prompt: string;
    metrics?: OptimizationMetrics;
    loadedContexts?: string[];
    warnings?: string[];
  }> {
    const warnings: string[] = [];

    if (!this.loader) {
      this.loader = new ContextLoader();
    }

    let context: any;

    try {
      // Parse and validate the initial context
      const ast = this.parser.parse(yaml);
      context = this.validator.validateStrict(ast);
    } catch (error) {
      warnings.push(
        `Initial context error: ${error instanceof Error ? error.message : 'Unknown error'}`
      );

      // Return fallback for invalid initial context
      return {
        prompt: 'Invalid initial context. Please check YAML syntax.',
        warnings,
      };
    }

    try {
      // Load the initial context
      await this.loader.load(context);
    } catch (error) {
      warnings.push(
        `Context loading error: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }

    // Process any initial trigger event
    if (initialEvent) {
      try {
        await this.processTriggersForEvent(initialEvent);
      } catch (error) {
        warnings.push(
          `Trigger processing error: ${error instanceof Error ? error.message : 'Unknown error'}`
        );
      }
    }

    // Get all loaded contexts and merge them
    const loadedContexts = this.loader.getLoadedContexts();
    if (loadedContexts.length === 0) {
      // Fallback to the initial context if nothing was loaded
      loadedContexts.push(context);
      warnings.push('No contexts loaded, using initial context only');
    }

    let mergedContext: any;
    let rawPrompt: string;
    let optimizedPrompt: string;

    try {
      // Merge all loaded contexts respecting precedence
      mergedContext = this.merger.merge(loadedContexts);
    } catch (error) {
      warnings.push(
        `Context merging error: ${error instanceof Error ? error.message : 'Unknown error'}`
      );

      // Fallback to first context if merging fails
      mergedContext = loadedContexts[0];
    }

    try {
      // Compile the merged context
      rawPrompt = this.compiler.compile(mergedContext, target);
    } catch (error) {
      warnings.push(
        `Compilation error: ${error instanceof Error ? error.message : 'Unknown error'}`
      );

      // Fallback prompt
      rawPrompt = this.createFallbackPrompt(mergedContext, target);
    }

    try {
      optimizedPrompt = this.optimizer.optimize(rawPrompt);
    } catch (error) {
      warnings.push(
        `Optimization error: ${error instanceof Error ? error.message : 'Unknown error'}`
      );

      // Use raw prompt if optimization fails
      optimizedPrompt = rawPrompt;
    }

    return {
      prompt: optimizedPrompt,
      metrics: this.optimizer.getMetrics() ?? undefined,
      loadedContexts: this.loader.getLoadedContexts().map((c) => c['@context'].id),
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  }

  /**
   * Process triggers for a given event
   */
  async processTriggersForEvent(event: TriggerEvent): Promise<void> {
    if (!this.loader) {
      throw new Error('Loader not initialized');
    }

    // Process event through trigger engine to get actions
    const triggerActions = await this.triggerEngine.processEvent(event);

    // Execute each action
    for (const action of triggerActions) {
      if (action.type === 'LOAD' && 'contextId' in action) {
        // Load additional context based on trigger
        try {
          const contextYaml = await this.loadContextFile(action.contextId);
          const ast = this.parser.parse(contextYaml);
          const context = this.validator.validateStrict(ast);
          await this.loader.load(context);
        } catch (_error) {}
      } else if (action.type === 'UNLOAD' && 'contextId' in action) {
        await this.loader.unload(action.contextId);
      } else if (action.type === 'UNLOAD_LRU') {
        // Unload least recently used contexts
        const except = 'except' in action ? action.except : [];
        const count = 'count' in action ? action.count : undefined;
        await this.loader.executeUnloadLRU(except, count);
      } else if (action.type === 'UNLOAD_ALL') {
        // Unload all contexts except protected ones
        const except = 'except' in action ? action.except : [];
        await this.loader.executeUnloadAll(except);
      }
    }
  }

  /**
   * Helper to load context file (to be implemented by user)
   */
  private async loadContextFile(contextId: string): Promise<string> {
    // This would be implemented by the user to load context files
    // For now, return a placeholder
    throw new Error(`Context loading for '${contextId}' must be implemented by user`);
  }

  /**
   * Get the current trigger engine for manual trigger management
   */
  getTriggerEngine(): TriggerEngine {
    return this.triggerEngine;
  }

  /**
   * Get the current loader for manual context management
   */
  getLoader(): ContextLoader | null {
    return this.loader;
  }

  /**
   * Get the current configuration
   */
  getConfig(): ConfigManager {
    return this.config;
  }

  /**
   * Update configuration at runtime
   */
  updateConfig(updates: Partial<DCLConfig>): void {
    this.config.updateConfig(updates);
    // Note: Some changes may require re-initialization of modules
  }
}
