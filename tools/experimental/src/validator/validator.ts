// Context Validator Implementation
// Validates parsed AST and produces validated Context objects

import type { z } from 'zod';
import type {
  AST,
  ConstraintsNode,
  ContextFileNode,
  DependenciesNode,
  EmitDirectivesNode,
  TriggersNode,
  UnloadSpecNode,
} from '../parser/ast';
import { type Context, ContextSchema } from '../types';
import type {
  ExtendedValidationResult,
  ValidatedContext,
  ValidationError,
  ValidationResult,
  ValidatorOptions,
} from './types';

/**
 * Transform AST to Context object structure
 */
function astToContext(ast: AST): Context {
  const contextFile = ast as ContextFileNode;
  const header = contextFile.header;
  const body = contextFile.body;

  // Build the context object from AST nodes
  const context: Context = {
    '@context': {
      type: header.contextType,
      id: header.id,
      ...(header.metadata?.version !== undefined && { version: header.metadata.version }),
      ...(header.metadata?.precedence !== undefined && { precedence: header.metadata.precedence }),
    },
  };

  // Add inheritance if present
  if (body.inheritance) {
    context['^inherit'] = body.inheritance.value;
  }

  // Add constraints if present
  if (body.constraints) {
    context['!constraints'] = transformConstraints(body.constraints);
  }

  // Add procedures if present
  if (body.procedures) {
    context['~procedures'] = body.procedures.procedures;
  }

  // Add triggers if present
  if (body.triggers) {
    context['&triggers'] = transformTriggers(body.triggers);
  }

  // Add emit directives if present
  if (body.emitDirectives) {
    context['@emit'] = transformEmitDirectives(body.emitDirectives);
  }

  // Add dependencies if present
  if (body.dependencies) {
    context['>dependencies'] = transformDependencies(body.dependencies);
  }

  // Add unload spec if present
  if (body.unloadSpec) {
    context['@unload'] = transformUnloadSpec(body.unloadSpec);
  }

  return context;
}

/**
 * Transform constraints node to context constraints
 */
function transformConstraints(constraints: ConstraintsNode): Context['!constraints'] {
  const result: Context['!constraints'] = {};

  if (constraints.never) {
    result.never = constraints.never;
  }

  if (constraints.always) {
    result.always = constraints.always;
  }

  if (constraints.threshold) {
    result.threshold = constraints.threshold;
  }

  return result;
}

/**
 * Transform triggers node to context triggers
 */
function transformTriggers(triggers: TriggersNode): Context['&triggers'] {
  const result: Context['&triggers'] = {};

  if (triggers.paths) {
    result.paths = triggers.paths;
  }

  if (triggers.imports) {
    result.imports = triggers.imports;
  }

  if (triggers.patterns) {
    result.patterns = triggers.patterns;
  }

  if (triggers.keywords) {
    result.keywords = triggers.keywords;
  }

  if (triggers.requires) {
    result.requires = triggers.requires;
  }

  return result;
}

/**
 * Transform emit directives node to context emit directives
 */
function transformEmitDirectives(emit: EmitDirectivesNode): Context['@emit'] {
  const result: Context['@emit'] = {};

  if (emit.position) {
    result.position = emit.position;
  }

  if (emit.repeat !== undefined) {
    result.repeat = emit.repeat;
  }

  if (emit.priority) {
    result.priority = emit.priority;
  }

  if (emit.mode) {
    result.mode = emit.mode;
  }

  return result;
}

/**
 * Transform dependencies node to context dependencies
 */
function transformDependencies(deps: DependenciesNode): Context['>dependencies'] {
  const result: Context['>dependencies'] = {};

  if (deps.adrs) {
    result.adrs = deps.adrs;
  }

  if (deps.domains) {
    result.domains = deps.domains;
  }

  return result;
}

/**
 * Transform unload spec node to context unload spec
 */
function transformUnloadSpec(unload: UnloadSpecNode): Context['@unload'] {
  const result: Context['@unload'] = {
    strategy: unload.strategy,
  };

  if (unload.protected) {
    result.protected = unload.protected;
  }

  if (unload.conditions) {
    result.conditions = unload.conditions;
  }

  if (unload.retain) {
    result.retain = unload.retain;
  }

  return result;
}

/**
 * Format Zod errors into ValidationError array
 */
function formatZodErrors(error: z.ZodError): ValidationError[] {
  return error.errors.map((err) => ({
    path: err.path.map((p) => String(p)),
    message: err.message,
    code: err.code,
    expected: (err as any).expected,
    received: (err as any).received,
  }));
}

/**
 * Validate constraint tightening rules
 * Children can only tighten parent constraints, never loosen
 */
function validateConstraintTightening(parent: Context | undefined, child: Context): string[] {
  const errors: string[] = [];

  if (!parent || !parent['!constraints'] || !child['!constraints']) {
    return errors;
  }

  const parentConstraints = parent['!constraints'];
  const childConstraints = child['!constraints'];

  // Check 'never' constraints - child must include all parent 'never' items
  if (parentConstraints.never && childConstraints.never) {
    const parentNever = new Set(parentConstraints.never);
    const childNever = new Set(childConstraints.never);

    for (const item of parentNever) {
      if (!childNever.has(item)) {
        errors.push(`Child context must include parent's 'never' constraint: ${item}`);
      }
    }
  } else if (parentConstraints.never && !childConstraints.never) {
    errors.push("Child context must inherit all parent 'never' constraints");
  }

  // Check 'always' constraints - child must include all parent 'always' items
  if (parentConstraints.always && childConstraints.always) {
    const parentAlways = new Set(parentConstraints.always);
    const childAlways = new Set(childConstraints.always);

    for (const item of parentAlways) {
      if (!childAlways.has(item)) {
        errors.push(`Child context must include parent's 'always' constraint: ${item}`);
      }
    }
  } else if (parentConstraints.always && !childConstraints.always) {
    errors.push("Child context must inherit all parent 'always' constraints");
  }

  // Check threshold constraints - child thresholds must be equal or stricter
  if (parentConstraints.threshold && childConstraints.threshold) {
    if (childConstraints.threshold.loc > parentConstraints.threshold.loc) {
      errors.push(
        `Child LOC threshold (${childConstraints.threshold.loc}) cannot be looser than parent (${parentConstraints.threshold.loc})`
      );
    }

    if (
      parentConstraints.threshold.files !== undefined &&
      childConstraints.threshold.files !== undefined &&
      childConstraints.threshold.files > parentConstraints.threshold.files
    ) {
      errors.push(
        `Child files threshold (${childConstraints.threshold.files}) cannot be looser than parent (${parentConstraints.threshold.files})`
      );
    }
  }

  return errors;
}

/**
 * Main validation function
 */
export function validate(
  ast: AST,
  _options: ValidatorOptions = {},
  parentContext?: Context
): ExtendedValidationResult {
  try {
    // Transform AST to Context object
    const context = astToContext(ast);

    // Validate with Zod schema
    const result = ContextSchema.safeParse(context);

    if (!result.success) {
      return {
        success: false,
        errors: formatZodErrors(result.error),
      };
    }

    // Additional validation rules
    const additionalErrors: ValidationError[] = [];

    // Validate context type
    const validTypes = ['root', 'domain', 'feature', 'adr'];
    if (!validTypes.includes(context['@context'].type)) {
      additionalErrors.push({
        path: ['@context', 'type'],
        message: `Invalid context type. Must be one of: ${validTypes.join(', ')}`,
        code: 'invalid_type',
        received: context['@context'].type,
      });
    }

    // Validate positive threshold values
    if (context['!constraints']?.threshold) {
      const threshold = context['!constraints'].threshold;

      if (threshold.loc <= 0) {
        additionalErrors.push({
          path: ['!constraints', 'threshold', 'loc'],
          message: 'LOC threshold must be a positive number',
          code: 'invalid_value',
          received: String(threshold.loc),
        });
      }

      if (threshold.files !== undefined && threshold.files <= 0) {
        additionalErrors.push({
          path: ['!constraints', 'threshold', 'files'],
          message: 'Files threshold must be a positive number',
          code: 'invalid_value',
          received: String(threshold.files),
        });
      }
    }

    // Validate constraint tightening if parent context provided
    if (parentContext) {
      const tighteningErrors = validateConstraintTightening(parentContext, context);
      tighteningErrors.forEach((error) => {
        additionalErrors.push({
          path: ['!constraints'],
          message: error,
          code: 'constraint_tightening_violation',
        });
      });
    }

    // Return final result
    if (additionalErrors.length > 0) {
      return {
        success: false,
        errors: additionalErrors,
      };
    }

    return {
      success: true,
      data: result.data as ValidatedContext,
    };
  } catch (error) {
    return {
      success: false,
      errors: [
        {
          path: [],
          message: error instanceof Error ? error.message : 'Unknown validation error',
          code: 'validation_error',
        },
      ],
    };
  }
}

/**
 * ContextValidator class for compatibility with existing interface
 */
export class ContextValidator {
  private options: ValidatorOptions;
  private parentContext?: Context;

  constructor(options: ValidatorOptions = {}) {
    this.options = options;
  }

  setParentContext(parent: Context): void {
    this.parentContext = parent;
  }

  validate(ast: AST): ExtendedValidationResult {
    return validate(ast, this.options, this.parentContext);
  }

  validateContext(context: Context): ValidationResult {
    return ContextSchema.safeParse(context);
  }

  /**
   * Validate and return Context directly, throwing on error
   * This is the simplified interface for the compiler pipeline
   */
  validateStrict(ast: AST): Context {
    const result = validate(ast, this.options, this.parentContext);
    if (!result.success) {
      const errorMessage =
        result.errors?.map((e) => e.message).join(', ') || 'Unknown validation error';
      throw new Error(`Validation failed: ${errorMessage}`);
    }
    if (!result.data) {
      throw new Error('Validation succeeded but no context returned');
    }
    return result.data;
  }
}
