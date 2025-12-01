// Transformation rules engine for Dynamic Context Language
// Implements compilation.rules transformations

import type {
  Constraints,
  Context,
  Dependencies,
  EmitDirectives,
  ImportTrigger,
  KeywordTrigger,
  PathTrigger,
  Procedures,
  Triggers,
} from '../types';

export interface TransformationResult {
  start: string[];
  main: string[];
  end: string[];
  metadata: {
    type?: string;
    id?: string;
    version?: string | number;
    emit?: EmitDirectives;
    thresholds?: {
      loc?: number;
      files?: number;
    };
    [key: string]: unknown;
  };
}

export class ContextTransformer {
  private result: TransformationResult = {
    start: [],
    main: [],
    end: [],
    metadata: {},
  };

  transform(context: Context): TransformationResult {
    this.result = {
      start: [],
      main: [],
      end: [],
      metadata: {},
    };

    // Process context header
    this.transformHeader(context['@context']);

    // Process inheritance if present
    if (context['^inherit']) {
      this.transformInheritance(context['^inherit']);
    }

    // Process constraints
    if (context['!constraints']) {
      this.transformConstraints(context['!constraints']);
    }

    // Process procedures
    if (context['~procedures']) {
      this.transformProcedures(context['~procedures']);
    }

    // Process triggers
    if (context['&triggers']) {
      this.transformTriggers(context['&triggers']);
    }

    // Process emit directives
    if (context['@emit']) {
      this.applyEmitDirectives(context['@emit']);
    }

    // Process dependencies
    if (context['>dependencies']) {
      this.transformDependencies(context['>dependencies']);
    }

    return this.result;
  }

  private transformHeader(header: Context['@context']): void {
    // CONTEXT_HEADER -> extract(type, id) + store(metadata)
    this.result.metadata.type = header.type;
    this.result.metadata.id = header.id;
    if (header.version) {
      this.result.metadata.version = header.version;
    }
    if (header.precedence) {
      this.result.metadata.precedence = header.precedence;
    }
  }

  private transformInheritance(inherit: string | string[]): void {
    // INHERITANCE -> load(parent_context) + merge + validate + flatten
    const parents = Array.isArray(inherit) ? inherit : [inherit];
    this.result.main.push(`Inherits from: ${parents.join(', ')}`);
    // Note: Actual parent loading and merging would happen at a higher level
    // This transformer just records the inheritance requirement
  }

  private transformConstraints(constraints: Constraints): void {
    // CONSTRAINT_NEVER -> position(START) + marker("CRITICAL") + text("NEVER: ") + join(items, ", ")
    // Also position at END
    if (constraints.never && constraints.never.length > 0) {
      const neverText = `CRITICAL: NEVER ${constraints.never.join(', ')}`;
      this.result.start.unshift(neverText); // Add to beginning of start
      this.result.end.push(neverText); // Add to end
    }

    // CONSTRAINT_ALWAYS -> position(START) + marker("IMPORTANT") + text("ALWAYS: ") + join(items, ", ")
    if (constraints.always && constraints.always.length > 0) {
      const alwaysText = `IMPORTANT: ALWAYS ${constraints.always.join(', ')}`;
      this.result.start.push(alwaysText);
    }

    // CONSTRAINT_THRESHOLD -> check and emit ABORT if exceeded
    if (constraints.threshold) {
      const threshold = constraints.threshold;
      const thresholdChecks: string[] = [];

      if (threshold.loc) {
        thresholdChecks.push(`THRESHOLD: LOC must not exceed ${threshold.loc}`);
        // Store for runtime checking
        if (!this.result.metadata.thresholds) {
          this.result.metadata.thresholds = {};
        }
        this.result.metadata.thresholds.loc = threshold.loc;
      }

      if (threshold.files) {
        thresholdChecks.push(`THRESHOLD: Files must not exceed ${threshold.files}`);
        if (!this.result.metadata.thresholds) {
          this.result.metadata.thresholds = {};
        }
        this.result.metadata.thresholds.files = threshold.files;
      }

      if (threshold.action) {
        thresholdChecks.push(
          `THRESHOLD ACTION: ${threshold.action.toUpperCase()} if thresholds exceeded`
        );
      }

      this.result.main.push(...thresholdChecks);
    }
  }

  private transformProcedures(procedures: Procedures): void {
    // PROCEDURE -> extract(name) + flatten(pre, steps, post) + enumerate(steps, 1) + validate
    for (const [name, procedure] of Object.entries(procedures)) {
      const procedureLines: string[] = [];
      procedureLines.push(`Procedure: ${name}`);

      // Pre-steps
      if (procedure.pre) {
        procedureLines.push('Pre-conditions:');
        const preSteps = this.flattenSteps(procedure.pre);
        preSteps.forEach((step, i) => {
          procedureLines.push(`  ${i + 1}. ${step}`);
        });
      }

      // Main steps
      procedureLines.push('Steps:');
      const mainSteps = this.flattenSteps(procedure.steps);
      mainSteps.forEach((step, i) => {
        procedureLines.push(`  ${i + 1}. ${step}`);
      });

      // Post-steps
      if (procedure.post) {
        procedureLines.push('Post-conditions:');
        const postSteps = this.flattenSteps(procedure.post);
        postSteps.forEach((step, i) => {
          procedureLines.push(`  ${i + 1}. ${step}`);
        });
      }

      // Validation
      if (procedure.validate && procedure.validate.length > 0) {
        procedureLines.push(`Validation: ${procedure.validate.join(', ')}`);
      }

      this.result.main.push(procedureLines.join('\n'));
    }
  }

  private flattenSteps(steps: string[] | Record<string, string>): string[] {
    if (Array.isArray(steps)) {
      return steps;
    }
    return Object.entries(steps).map(([key, value]) => `${key}: ${value}`);
  }

  private transformTriggers(triggers: Triggers): void {
    const triggerRules: string[] = [];

    // TRIGGER_PATH -> compile_glob(pattern) + register(PATH_MATCH, pattern, LOAD(context))
    if (triggers.paths) {
      if (Array.isArray(triggers.paths)) {
        triggerRules.push(`Path triggers: ${triggers.paths.join(', ')}`);
      } else {
        const pathTrigger = triggers.paths as PathTrigger;
        if (pathTrigger.include) {
          triggerRules.push(`Path includes: ${pathTrigger.include.join(', ')}`);
        }
        if (pathTrigger.exclude) {
          triggerRules.push(`Path excludes: ${pathTrigger.exclude.join(', ')}`);
        }
      }
    }

    // TRIGGER_IMPORT -> register(IMPORT_DETECT, packages, LOAD(context))
    if (triggers.imports) {
      if (Array.isArray(triggers.imports)) {
        triggerRules.push(`Import triggers: ${triggers.imports.join(', ')}`);
      } else {
        const importTrigger = triggers.imports as ImportTrigger;
        if (importTrigger.packages) {
          triggerRules.push(`Package imports: ${importTrigger.packages.join(', ')}`);
        }
        if (importTrigger.local) {
          triggerRules.push(`Local imports: ${importTrigger.local.join(', ')}`);
        }
      }
    }

    // TRIGGER_KEYWORD -> register based on type (strong/weak)
    if (triggers.keywords) {
      if (Array.isArray(triggers.keywords)) {
        triggerRules.push(`Keywords: ${triggers.keywords.join(', ')}`);
      } else {
        const keywordTrigger = triggers.keywords as KeywordTrigger;
        if (keywordTrigger.strong) {
          triggerRules.push(`Strong keywords (priority 1): ${keywordTrigger.strong.join(', ')}`);
        }
        if (keywordTrigger.weak) {
          triggerRules.push(`Weak keywords (priority 3): ${keywordTrigger.weak.join(', ')}`);
        }
      }
    }

    // Pattern triggers
    if (triggers.patterns) {
      if (triggers.patterns.functions) {
        triggerRules.push(`Function patterns: ${triggers.patterns.functions.join(', ')}`);
      }
      if (triggers.patterns.classes) {
        triggerRules.push(`Class patterns: ${triggers.patterns.classes.join(', ')}`);
      }
      if (triggers.patterns.regex) {
        triggerRules.push(`Regex patterns: ${triggers.patterns.regex.join(', ')}`);
      }
    }

    // Require triggers
    if (triggers.requires) {
      triggerRules.push(`Required domains: ${triggers.requires.domains.join(', ')}`);
      if (triggers.requires.lazy) {
        triggerRules.push(`Lazy loaded: ${triggers.requires.lazy.join(', ')}`);
      }
    }

    if (triggerRules.length > 0) {
      this.result.main.push(`Triggers:\n${triggerRules.map((r) => `  - ${r}`).join('\n')}`);
    }
  }

  private applyEmitDirectives(directives: EmitDirectives): void {
    // EMIT_DIRECTIVE -> position based on directives
    if (!directives.position) {
      return;
    }

    // Handle position directives
    for (const pos of directives.position) {
      if (pos === 'start') {
        // Content would be prepended
        if (!this.result.metadata.emit) {
          this.result.metadata.emit = {} as EmitDirectives;
        }
        (this.result.metadata.emit as Record<string, unknown>).start = true;
      } else if (pos === 'end') {
        // Content would be appended
        if (!this.result.metadata.emit) {
          this.result.metadata.emit = {} as EmitDirectives;
        }
        (this.result.metadata.emit as Record<string, unknown>).end = true;
      } else if (typeof pos === 'number') {
        // Specific position
        if (!this.result.metadata.emit) {
          this.result.metadata.emit = {} as EmitDirectives;
        }
        const emit = this.result.metadata.emit as Record<string, unknown[]>;
        if (!emit.positions) {
          emit.positions = [];
        }
        emit.positions.push(pos);
      }
    }

    // Handle repeat directive
    if (directives.repeat && directives.repeat > 1) {
      if (!this.result.metadata.emit) {
        this.result.metadata.emit = {} as EmitDirectives;
      }
      this.result.metadata.emit.repeat = directives.repeat;
    }

    // Handle priority
    if (directives.priority) {
      if (!this.result.metadata.emit) {
        this.result.metadata.emit = {} as EmitDirectives;
      }
      this.result.metadata.emit.priority = directives.priority;
    }

    // Handle mode
    if (directives.mode) {
      this.result.metadata.emit = this.result.metadata.emit || {};
      this.result.metadata.emit.mode = directives.mode;
    }
  }

  private transformDependencies(dependencies: Dependencies): void {
    const depLines: string[] = [];

    // DEPENDENCY_ADR -> conditional loading
    if (dependencies.adrs) {
      if (dependencies.adrs.always && dependencies.adrs.always.length > 0) {
        depLines.push(`Always load ADRs: ${dependencies.adrs.always.join(', ')}`);
      }
      if (dependencies.adrs.conditional) {
        for (const cond of dependencies.adrs.conditional) {
          depLines.push(`When ${cond.when}: load ${cond.load.join(', ')}`);
        }
      }
    }

    // Domain dependencies
    if (dependencies.domains && dependencies.domains.length > 0) {
      depLines.push(`Required domains: ${dependencies.domains.join(', ')}`);
    }

    if (depLines.length > 0) {
      this.result.main.push(`Dependencies:\n${depLines.map((l) => `  - ${l}`).join('\n')}`);
    }
  }
}
