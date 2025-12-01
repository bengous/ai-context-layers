// Configuration module for DCL Compiler
// Manages configuration loading from environment variables and files

import {
  type CompilerConfig,
  type DCLConfig,
  DCLConfigSchema,
  defaultConfig,
  type ErrorHandlingConfig,
  type LoaderConfig,
  type MergerConfig,
  type OptimizationConfig,
  type PerformanceConfig,
  type TokenConfig,
  type TriggerConfig,
} from './schema';

export * from './schema';

/**
 * Configuration manager for DCL Compiler
 */
export class ConfigManager {
  private config: DCLConfig;
  private envPrefix = 'DCL_';

  constructor(initialConfig?: Partial<DCLConfig>) {
    // Start with defaults
    this.config = { ...defaultConfig };

    // Load from environment variables
    this.loadFromEnv();

    // Apply any provided overrides
    if (initialConfig) {
      this.merge(initialConfig);
    }

    // Validate final configuration
    this.validate();
  }

  /**
   * Load configuration from environment variables
   */
  private loadFromEnv(): void {
    const env = process.env;

    // Token configuration
    if (env[`${this.envPrefix}MAX_TOKENS`]) {
      const v = env[`${this.envPrefix}MAX_TOKENS`];
      if (v) {
        this.config.tokens.maxTokens = Number.parseInt(v, 10);
      }
    }
    if (env[`${this.envPrefix}TOKEN_COUNT_METHOD`]) {
      const v = env[`${this.envPrefix}TOKEN_COUNT_METHOD`];
      if (v === 'estimate' || v === 'tiktoken' || v === 'gpt3') {
        this.config.tokens.tokenCountMethod = v;
      }
    }

    // Optimization configuration
    if (env[`${this.envPrefix}OPTIMIZATION_ENABLED`]) {
      this.config.optimization.enabled = env[`${this.envPrefix}OPTIMIZATION_ENABLED`] === 'true';
    }
    if (env[`${this.envPrefix}OPTIMIZATION_MODE`]) {
      const v = env[`${this.envPrefix}OPTIMIZATION_MODE`];
      if (v === 'aggressive' || v === 'balanced' || v === 'conservative') {
        this.config.optimization.mode = v;
      }
    }
    if (env[`${this.envPrefix}TARGET_REDUCTION`]) {
      const v = env[`${this.envPrefix}TARGET_REDUCTION`];
      if (v) {
        this.config.optimization.targetReduction = Number.parseInt(v, 10);
      }
    }

    // Loader configuration
    if (env[`${this.envPrefix}MAX_CONTEXTS`]) {
      const v = env[`${this.envPrefix}MAX_CONTEXTS`];
      if (v) {
        this.config.loader.maxContexts = Number.parseInt(v, 10);
      }
    }
    if (env[`${this.envPrefix}IDLE_THRESHOLD`]) {
      const v = env[`${this.envPrefix}IDLE_THRESHOLD`];
      if (v) {
        this.config.loader.idleThreshold = Number.parseInt(v, 10);
      }
    }
    if (env[`${this.envPrefix}TOKEN_PRESSURE_THRESHOLD`]) {
      const v = env[`${this.envPrefix}TOKEN_PRESSURE_THRESHOLD`];
      if (v) {
        this.config.loader.tokenPressureThreshold = Number.parseFloat(v);
      }
    }
    if (env[`${this.envPrefix}DEFAULT_STRATEGY`]) {
      const v = env[`${this.envPrefix}DEFAULT_STRATEGY`];
      if (v === 'LRU' || v === 'LFU' || v === 'FIFO' || v === 'priority') {
        this.config.loader.defaultStrategy = v;
      }
    }
    if (env[`${this.envPrefix}PROTECTED_CONTEXTS`]) {
      this.config.loader.protectedContexts = env[`${this.envPrefix}PROTECTED_CONTEXTS`]?.split(',');
    }

    // Trigger configuration
    if (env[`${this.envPrefix}TRIGGERS_ENABLED`]) {
      this.config.triggers.enabled = env[`${this.envPrefix}TRIGGERS_ENABLED`] === 'true';
    }
    if (env[`${this.envPrefix}MAX_RULES_PER_EVENT`]) {
      const v = env[`${this.envPrefix}MAX_RULES_PER_EVENT`];
      if (v) {
        this.config.triggers.maxRulesPerEvent = Number.parseInt(v, 10);
      }
    }
    if (env[`${this.envPrefix}PERFORMANCE_LOGGING`]) {
      this.config.triggers.performanceLogging =
        env[`${this.envPrefix}PERFORMANCE_LOGGING`] === 'true';
    }

    // Compiler configuration
    if (env[`${this.envPrefix}DEFAULT_TARGET`]) {
      const v = env[`${this.envPrefix}DEFAULT_TARGET`];
      if (v === 'claude' || v === 'gpt' || v === 'minimal') {
        this.config.compiler.defaultTarget = v;
      }
    }
    if (env[`${this.envPrefix}USE_MARKDOWN`]) {
      this.config.compiler.formatting.useMarkdown = env[`${this.envPrefix}USE_MARKDOWN`] === 'true';
    }

    // Error handling configuration
    if (env[`${this.envPrefix}THROW_ON_ERROR`]) {
      this.config.errorHandling.throwOnError = env[`${this.envPrefix}THROW_ON_ERROR`] === 'true';
    }
    if (env[`${this.envPrefix}ENABLE_WARNINGS`]) {
      this.config.errorHandling.enableWarnings = env[`${this.envPrefix}ENABLE_WARNINGS`] === 'true';
    }
    if (env[`${this.envPrefix}LOG_ERRORS`]) {
      this.config.errorHandling.logErrors = env[`${this.envPrefix}LOG_ERRORS`] === 'true';
    }

    // Performance configuration
    if (env[`${this.envPrefix}ENABLE_METRICS`]) {
      this.config.performance.enableMetrics = env[`${this.envPrefix}ENABLE_METRICS`] === 'true';
    }
    if (env[`${this.envPrefix}LOG_PERFORMANCE`]) {
      this.config.performance.logPerformance = env[`${this.envPrefix}LOG_PERFORMANCE`] === 'true';
    }
    if (env[`${this.envPrefix}CACHE_SIZE`]) {
      const v = env[`${this.envPrefix}CACHE_SIZE`];
      if (v) {
        this.config.performance.cacheSize = Number.parseInt(v, 10);
      }
    }
  }

  /**
   * Merge configuration objects
   */
  private merge(override: Partial<DCLConfig>): void {
    // Deep merge configuration
    if (override.tokens) {
      this.config.tokens = { ...this.config.tokens, ...override.tokens };
    }
    if (override.optimization) {
      this.config.optimization = {
        ...this.config.optimization,
        ...override.optimization,
        deduplication: override.optimization.deduplication
          ? { ...this.config.optimization.deduplication, ...override.optimization.deduplication }
          : this.config.optimization.deduplication,
        attention: override.optimization.attention
          ? { ...this.config.optimization.attention, ...override.optimization.attention }
          : this.config.optimization.attention,
      };
    }
    if (override.loader) {
      this.config.loader = { ...this.config.loader, ...override.loader };
    }
    if (override.triggers) {
      this.config.triggers = {
        ...this.config.triggers,
        ...override.triggers,
        defaultPatterns: override.triggers.defaultPatterns
          ? { ...this.config.triggers.defaultPatterns, ...override.triggers.defaultPatterns }
          : this.config.triggers.defaultPatterns,
      };
    }
    if (override.compiler) {
      this.config.compiler = {
        ...this.config.compiler,
        ...override.compiler,
        formatting: override.compiler.formatting
          ? { ...this.config.compiler.formatting, ...override.compiler.formatting }
          : this.config.compiler.formatting,
        emitOptions: override.compiler.emitOptions
          ? { ...this.config.compiler.emitOptions, ...override.compiler.emitOptions }
          : this.config.compiler.emitOptions,
      };
    }
    if (override.merger) {
      this.config.merger = {
        ...this.config.merger,
        ...override.merger,
        mergeStrategies: override.merger.mergeStrategies
          ? { ...this.config.merger.mergeStrategies, ...override.merger.mergeStrategies }
          : this.config.merger.mergeStrategies,
      };
    }
    if (override.errorHandling) {
      this.config.errorHandling = { ...this.config.errorHandling, ...override.errorHandling };
    }
    if (override.performance) {
      this.config.performance = { ...this.config.performance, ...override.performance };
    }
  }

  /**
   * Validate the configuration
   */
  private validate(): void {
    const result = DCLConfigSchema.safeParse(this.config);
    if (!result.success) {
      throw new Error(`Invalid configuration: ${result.error.message}`);
    }
    this.config = result.data;
  }

  /**
   * Get the full configuration
   */
  getConfig(): DCLConfig {
    return this.config;
  }

  /**
   * Get token configuration
   */
  getTokenConfig(): TokenConfig {
    return this.config.tokens;
  }

  /**
   * Get optimization configuration
   */
  getOptimizationConfig(): OptimizationConfig {
    return this.config.optimization;
  }

  /**
   * Get loader configuration
   */
  getLoaderConfig(): LoaderConfig {
    return this.config.loader;
  }

  /**
   * Get trigger configuration
   */
  getTriggerConfig(): TriggerConfig {
    return this.config.triggers;
  }

  /**
   * Get compiler configuration
   */
  getCompilerConfig(): CompilerConfig {
    return this.config.compiler;
  }

  /**
   * Get merger configuration
   */
  getMergerConfig(): MergerConfig {
    return this.config.merger;
  }

  /**
   * Get error handling configuration
   */
  getErrorHandlingConfig(): ErrorHandlingConfig {
    return this.config.errorHandling;
  }

  /**
   * Get performance configuration
   */
  getPerformanceConfig(): PerformanceConfig {
    return this.config.performance;
  }

  /**
   * Update configuration at runtime
   */
  updateConfig(updates: Partial<DCLConfig>): void {
    this.merge(updates);
    this.validate();
  }

  /**
   * Reset to default configuration
   */
  reset(): void {
    this.config = { ...defaultConfig };
  }

  /**
   * Export configuration as JSON
   */
  toJSON(): string {
    return JSON.stringify(this.config, null, 2);
  }

  /**
   * Load configuration from JSON string
   */
  fromJSON(json: string): void {
    try {
      const parsed = JSON.parse(json);
      this.config = { ...defaultConfig };
      this.merge(parsed);
      this.validate();
    } catch (error) {
      throw new Error(`Failed to parse configuration JSON: ${error}`);
    }
  }
}

// Global configuration instance
let globalConfig: ConfigManager | null = null;

/**
 * Get or create the global configuration instance
 */
export function getConfig(): ConfigManager {
  if (!globalConfig) {
    globalConfig = new ConfigManager();
  }
  return globalConfig;
}

/**
 * Set the global configuration
 */
export function setConfig(config: Partial<DCLConfig>): void {
  if (globalConfig) {
    globalConfig.updateConfig(config);
  } else {
    globalConfig = new ConfigManager(config);
  }
}

/**
 * Reset the global configuration to defaults
 */
export function resetConfig(): void {
  if (globalConfig) {
    globalConfig.reset();
  } else {
    globalConfig = new ConfigManager();
  }
}
