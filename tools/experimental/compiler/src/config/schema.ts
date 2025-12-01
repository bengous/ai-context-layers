// Configuration schema for DCL Compiler
// Defines all configurable options with defaults and validation

import { z } from 'zod';

// Token configuration
export const TokenConfigSchema = z.object({
  maxTokens: z.number().min(100).max(128000).default(8000),
  tokenCountMethod: z.enum(['estimate', 'tiktoken', 'gpt3']).default('estimate'),
  estimateMultiplier: z.number().min(1).max(2).default(1.3),
  reserveTokens: z.number().min(0).max(1000).default(100),
});

// Optimization configuration
export const OptimizationConfigSchema = z.object({
  enabled: z.boolean().default(true),
  mode: z.enum(['aggressive', 'balanced', 'conservative']).default('balanced'),
  targetReduction: z.number().min(0).max(50).default(30),
  deduplication: z
    .object({
      enabled: z.boolean().default(true),
      mergeThreshold: z.number().min(0).max(1).default(0.8),
      referenceStyle: z.enum(['ref', 'see_above', 'as_mentioned']).default('see_above'),
    })
    .default({
      enabled: true,
      mergeThreshold: 0.8,
      referenceStyle: 'see_above',
    }),
  attention: z
    .object({
      enabled: z.boolean().default(true),
      criticalRepetitions: z.number().min(1).max(5).default(3),
      edgeWindowSize: z.number().min(1).max(10).default(5),
      preserveStructure: z.boolean().default(true),
    })
    .default({
      enabled: true,
      criticalRepetitions: 3,
      edgeWindowSize: 5,
      preserveStructure: true,
    }),
  preserveSemantics: z.boolean().default(true),
  semanticThreshold: z.number().min(0).max(1).default(0.8),
});

// Loader configuration
export const LoaderConfigSchema = z.object({
  maxContexts: z.number().min(1).max(100).default(20),
  idleThreshold: z.number().min(1).max(100).default(10),
  tokenPressureThreshold: z.number().min(0.5).max(0.95).default(0.8),
  defaultStrategy: z.enum(['LRU', 'LFU', 'FIFO', 'priority']).default('LRU'),
  protectedContexts: z.array(z.string()).default(['root', 'security']),
  enableAutoUnload: z.boolean().default(true),
  enableTokenManagement: z.boolean().default(true),
  cascadeLoading: z.boolean().default(true),
});

// Trigger configuration
export const TriggerConfigSchema = z.object({
  enabled: z.boolean().default(true),
  maxRulesPerEvent: z.number().min(1).max(1000).default(100),
  enableCascading: z.boolean().default(true),
  performanceLogging: z.boolean().default(false),
  defaultPatterns: z.object({
    enablePathTriggers: z.boolean().default(true),
    enableImportTriggers: z.boolean().default(true),
    enableKeywordTriggers: z.boolean().default(true),
    enablePatternTriggers: z.boolean().default(true),
  }),
});

// Compiler configuration
export const CompilerConfigSchema = z.object({
  defaultTarget: z.enum(['claude', 'gpt', 'minimal']).default('claude'),
  formatting: z.object({
    useMarkdown: z.boolean().default(true),
    useNumberedLists: z.boolean().default(true),
    useBulletPoints: z.boolean().default(true),
    maxLineLength: z.number().min(50).max(200).default(120),
    indentSize: z.number().min(2).max(8).default(2),
  }),
  emitOptions: z.object({
    defaultPosition: z.array(z.enum(['start', 'end'])).default(['start']),
    defaultRepetitions: z.number().min(1).max(5).default(2),
    defaultPriority: z.enum(['critical', 'high', 'normal', 'low']).default('normal'),
  }),
});

// Merger configuration
export const MergerConfigSchema = z.object({
  respectPrecedence: z.boolean().default(true),
  mergeStrategies: z.object({
    constraints: z.enum(['union', 'intersection', 'override']).default('union'),
    procedures: z.enum(['merge', 'override']).default('merge'),
  }),
  conflictResolution: z.enum(['first', 'last', 'highest_precedence']).default('highest_precedence'),
});

// Error handling configuration
export const ErrorHandlingConfigSchema = z.object({
  throwOnError: z.boolean().default(false),
  enableWarnings: z.boolean().default(true),
  fallbackStrategy: z.enum(['minimal', 'partial', 'empty']).default('partial'),
  maxWarnings: z.number().min(0).max(100).default(10),
  logErrors: z.boolean().default(true),
});

// Performance configuration
export const PerformanceConfigSchema = z.object({
  enableMetrics: z.boolean().default(true),
  logPerformance: z.boolean().default(false),
  cacheParsedContexts: z.boolean().default(true),
  cacheSize: z.number().min(0).max(100).default(20),
  parallelProcessing: z.boolean().default(false),
});

// Main configuration schema
export const DCLConfigSchema = z.object({
  tokens: TokenConfigSchema,
  optimization: OptimizationConfigSchema,
  loader: LoaderConfigSchema,
  triggers: TriggerConfigSchema,
  compiler: CompilerConfigSchema,
  merger: MergerConfigSchema,
  errorHandling: ErrorHandlingConfigSchema,
  performance: PerformanceConfigSchema,
});

// Type exports
export type TokenConfig = z.infer<typeof TokenConfigSchema>;
export type OptimizationConfig = z.infer<typeof OptimizationConfigSchema>;
export type LoaderConfig = z.infer<typeof LoaderConfigSchema>;
export type TriggerConfig = z.infer<typeof TriggerConfigSchema>;
export type CompilerConfig = z.infer<typeof CompilerConfigSchema>;
export type MergerConfig = z.infer<typeof MergerConfigSchema>;
export type ErrorHandlingConfig = z.infer<typeof ErrorHandlingConfigSchema>;
export type PerformanceConfig = z.infer<typeof PerformanceConfigSchema>;
export type DCLConfig = z.infer<typeof DCLConfigSchema>;

// Default configuration
export const defaultConfig: DCLConfig = {
  tokens: TokenConfigSchema.parse({}),
  optimization: OptimizationConfigSchema.parse({}),
  loader: LoaderConfigSchema.parse({}),
  triggers: TriggerConfigSchema.parse({}),
  compiler: CompilerConfigSchema.parse({}),
  merger: MergerConfigSchema.parse({}),
  errorHandling: ErrorHandlingConfigSchema.parse({}),
  performance: PerformanceConfigSchema.parse({}),
};
