// Dynamic Context Language Implementation Schemas

import { z } from 'zod';

// Core Types
type ContextType = 'root' | 'domain' | 'feature' | 'adr';
type ActionType = 'abort' | 'warn' | 'pause';
type PriorityLevel = 'critical' | 'high' | 'normal' | 'low';
type UnloadStrategy = 'LRU' | 'LFU' | 'FIFO' | 'priority';
type Position = 'start' | 'end' | number;

// Context Header
interface ContextHeader {
  type: ContextType;
  id: string;
  version?: number;
  precedence?: number;
}

// Constraints
interface Constraints {
  never?: string[];
  always?: string[];
  threshold?: {
    loc: number;
    files?: number;
    action?: ActionType;
  };
}

// Procedures
interface Procedure {
  pre?: string[] | Record<string, string>;
  steps: string[] | Record<string, string>;
  post?: string[] | Record<string, string>;
  validate?: string[];
}

type Procedures = Record<string, Procedure>;

// Triggers
interface PathTrigger {
  include?: string[];
  exclude?: string[];
}

interface ImportTrigger {
  packages?: string[];
  local?: string[];
}

interface PatternTrigger {
  functions?: string[];
  classes?: string[];
  regex?: string[];
}

interface KeywordTrigger {
  strong?: string[];
  weak?: string[];
}

interface RequireTrigger {
  domains: string[];
  lazy?: string[];
}

interface Triggers {
  paths?: string[] | PathTrigger;
  imports?: string[] | ImportTrigger;
  patterns?: PatternTrigger;
  keywords?: string[] | KeywordTrigger;
  requires?: RequireTrigger;
}

// Emit Directives
interface EmitDirectives {
  position?: Position[];
  repeat?: number;
  priority?: PriorityLevel;
  mode?: 'critical' | 'normal' | 'verbose';
}

// Dependencies
interface ConditionalAdr {
  when: string;
  load: string[];
}

interface Dependencies {
  adrs?: {
    always: string[];
    conditional?: ConditionalAdr[];
  };
  domains?: string[];
}

// Unload Specification
interface UnloadCondition {
  idle_turns?: number;
  token_pressure?: number;
  context_switch?: boolean;
}

interface UnloadSpec {
  strategy: UnloadStrategy;
  protected?: string[];
  conditions?: UnloadCondition[];
  retain?: {
    constraints: boolean;
    procedures?: boolean;
  };
}

// Main Context Interface
interface Context {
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
const ContextTypeSchema = z.enum(['root', 'domain', 'feature', 'adr']);
const ActionTypeSchema = z.enum(['abort', 'warn', 'pause']);
const PriorityLevelSchema = z.enum(['critical', 'high', 'normal', 'low']);
const UnloadStrategySchema = z.enum(['LRU', 'LFU', 'FIFO', 'priority']);

const ContextHeaderSchema = z.object({
  type: ContextTypeSchema,
  id: z.string(),
  version: z.number().optional(),
  precedence: z.number().optional(),
});

const ConstraintsSchema = z.object({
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

const ProcedureSchema = z.object({
  pre: z.union([z.array(z.string()), z.record(z.string())]).optional(),
  steps: z.union([z.array(z.string()), z.record(z.string())]),
  post: z.union([z.array(z.string()), z.record(z.string())]).optional(),
  validate: z.array(z.string()).optional(),
});

const TriggersSchema = z.object({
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

const EmitDirectivesSchema = z.object({
  position: z.array(z.union([z.literal('start'), z.literal('end'), z.number()])).optional(),
  repeat: z.number().optional(),
  priority: PriorityLevelSchema.optional(),
  mode: z.enum(['critical', 'normal', 'verbose']).optional(),
});

const ContextSchema = z.object({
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

// Parser Classes
class ContextParser {
  parse(_yaml: string): Context {
    // Implementation: YAML -> AST -> Context
    throw new Error('Implementation required');
  }
}

class ContextValidator {
  validate(context: Context): z.SafeParseReturnType<Context, Context> {
    return ContextSchema.safeParse(context);
  }
}

class ContextCompiler {
  compile(_context: Context, _target: 'claude' | 'gpt' | 'minimal'): string {
    // Implementation: Context -> Optimized Prompt
    throw new Error('Implementation required');
  }
}

class ContextLoader {
  private stack: Context[] = [];
  private triggers: Map<string, Context> = new Map();

  load(context: Context): void {
    this.stack.push(context);
  }

  unload(id: string): void {
    this.stack = this.stack.filter((c) => c['@context'].id !== id);
  }

  match(event: string): Context | undefined {
    return this.triggers.get(event);
  }
}

class TriggerEngine {
  private rules: Map<string, () => void> = new Map();

  register(pattern: string, action: () => void): void {
    this.rules.set(pattern, action);
  }

  evaluate(event: string): void {
    for (const [pattern, action] of this.rules) {
      if (this.matches(event, pattern)) {
        action();
      }
    }
  }

  private matches(_event: string, _pattern: string): boolean {
    // Implementation: Pattern matching logic
    throw new Error('Implementation required');
  }
}

// Export Types and Classes
export type {
  Context,
  ContextHeader,
  Constraints,
  Procedures,
  Triggers,
  EmitDirectives,
  Dependencies,
  UnloadSpec,
};

export {
  ContextSchema,
  ContextParser,
  ContextValidator,
  ContextCompiler,
  ContextLoader,
  TriggerEngine,
};
