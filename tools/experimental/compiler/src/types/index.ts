// Dynamic Context Language Implementation Schemas

import { z } from 'zod';

// Re-export trigger event types
export type { TriggerEvent } from '../triggers/events';

// Core Types
export type ContextType = 'root' | 'domain' | 'feature' | 'adr';
export type ActionType = 'abort' | 'warn' | 'pause';
export type PriorityLevel = 'critical' | 'high' | 'normal' | 'low';
export type UnloadStrategy = 'LRU' | 'LFU' | 'FIFO' | 'priority';
export type Position = 'start' | 'end' | number;
export type CompilationTarget = 'claude' | 'gpt' | 'minimal';

// Context Header
export interface ContextHeader {
  type: ContextType;
  id: string;
  version?: string | number;
  precedence?: number;
}

// Constraints
export interface Constraints {
  never?: string[];
  always?: string[];
  threshold?: {
    loc: number;
    files?: number;
    action?: ActionType;
  };
}

// Procedures
export interface Procedure {
  pre?: string[] | Record<string, string>;
  steps: string[] | Record<string, string>;
  post?: string[] | Record<string, string>;
  validate?: string[];
}

export type Procedures = Record<string, Procedure>;

// Triggers
export interface PathTrigger {
  include?: string[];
  exclude?: string[];
}

export interface ImportTrigger {
  packages?: string[];
  local?: string[];
}

export interface PatternTrigger {
  functions?: string[];
  classes?: string[];
  regex?: string[];
}

export interface KeywordTrigger {
  strong?: string[];
  weak?: string[];
}

export interface RequireTrigger {
  domains: string[];
  lazy?: string[];
}

export interface Triggers {
  paths?: string[] | PathTrigger;
  imports?: string[] | ImportTrigger;
  patterns?: PatternTrigger;
  keywords?: string[] | KeywordTrigger;
  requires?: RequireTrigger;
}

// Emit Directives
export interface EmitDirectives {
  position?: Position[];
  repeat?: number;
  priority?: PriorityLevel;
  mode?: 'critical' | 'normal' | 'verbose';
}

// Dependencies
export interface ConditionalADR {
  when: string;
  load: string[];
}

export interface Dependencies {
  adrs?: {
    always: string[];
    conditional?: ConditionalADR[];
  };
  domains?: string[];
}

// Unload Specification
export interface UnloadCondition {
  idle_turns?: number;
  token_pressure?: number;
  context_switch?: boolean;
}

export interface UnloadSpec {
  strategy: UnloadStrategy;
  protected?: string[];
  conditions?: UnloadCondition[];
  retain?: {
    constraints: boolean;
    procedures?: boolean;
  };
}

// Main Context Interface
export interface Context {
  '@context': ContextHeader;
  '^inherit'?: string | string[];
  '!constraints'?: Constraints;
  '~procedures'?: Procedures;
  '&triggers'?: Triggers;
  '@emit'?: EmitDirectives;
  '>dependencies'?: Dependencies;
  '@unload'?: UnloadSpec;
}

// Zod Schemas for Validation
export const ContextTypeSchema = z.enum(['root', 'domain', 'feature', 'adr']);
export const ActionTypeSchema = z.enum(['abort', 'warn', 'pause']);
export const PriorityLevelSchema = z.enum(['critical', 'high', 'normal', 'low']);
export const UnloadStrategySchema = z.enum(['LRU', 'LFU', 'FIFO', 'priority']);

export const ContextHeaderSchema = z.object({
  type: ContextTypeSchema,
  id: z.string(),
  version: z.union([z.string(), z.number()]).optional(),
  precedence: z.number().optional(),
});

export const ConstraintsSchema = z.object({
  never: z.array(z.string()).optional(),
  always: z.array(z.string()).optional(),
  threshold: z
    .object({
      loc: z.number(),
      files: z.number().optional(),
      action: ActionTypeSchema.optional(),
    })
    .optional(),
});

export const ProcedureSchema = z.object({
  pre: z.union([z.array(z.string()), z.record(z.string())]).optional(),
  steps: z.union([z.array(z.string()), z.record(z.string())]),
  post: z.union([z.array(z.string()), z.record(z.string())]).optional(),
  validate: z.array(z.string()).optional(),
});

export const TriggersSchema = z.object({
  paths: z
    .union([
      z.array(z.string()),
      z.object({
        include: z.array(z.string()).optional(),
        exclude: z.array(z.string()).optional(),
      }),
    ])
    .optional(),
  imports: z
    .union([
      z.array(z.string()),
      z.object({
        packages: z.array(z.string()).optional(),
        local: z.array(z.string()).optional(),
      }),
    ])
    .optional(),
  patterns: z
    .object({
      functions: z.array(z.string()).optional(),
      classes: z.array(z.string()).optional(),
      regex: z.array(z.string()).optional(),
    })
    .optional(),
  keywords: z
    .union([
      z.array(z.string()),
      z.object({
        strong: z.array(z.string()).optional(),
        weak: z.array(z.string()).optional(),
      }),
    ])
    .optional(),
  requires: z
    .object({
      domains: z.array(z.string()),
      lazy: z.array(z.string()).optional(),
    })
    .optional(),
});

export const EmitDirectivesSchema = z.object({
  position: z.array(z.union([z.literal('start'), z.literal('end'), z.number()])).optional(),
  repeat: z.number().optional(),
  priority: PriorityLevelSchema.optional(),
  mode: z.enum(['critical', 'normal', 'verbose']).optional(),
});

export const ContextSchema = z.object({
  '@context': ContextHeaderSchema,
  '^inherit': z.union([z.string(), z.array(z.string())]).optional(),
  '!constraints': ConstraintsSchema.optional(),
  '~procedures': z.record(ProcedureSchema).optional(),
  '&triggers': TriggersSchema.optional(),
  '@emit': EmitDirectivesSchema.optional(),
  '>dependencies': z
    .object({
      adrs: z
        .object({
          always: z.array(z.string()),
          conditional: z
            .array(
              z.object({
                when: z.string(),
                load: z.array(z.string()),
              })
            )
            .optional(),
        })
        .optional(),
      domains: z.array(z.string()).optional(),
    })
    .optional(),
  '@unload': z
    .object({
      strategy: UnloadStrategySchema,
      protected: z.array(z.string()).optional(),
      conditions: z
        .array(
          z.object({
            idle_turns: z.number().optional(),
            token_pressure: z.number().optional(),
            context_switch: z.boolean().optional(),
          })
        )
        .optional(),
      retain: z
        .object({
          constraints: z.boolean(),
          procedures: z.boolean().optional(),
        })
        .optional(),
    })
    .optional(),
});

// Note: Implementation classes have been moved to their respective modules
// This file now contains only type definitions and schemas
