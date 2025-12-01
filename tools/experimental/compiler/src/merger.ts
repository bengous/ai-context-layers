// Context Merger for Dynamic Context Language
// Merges multiple contexts respecting precedence and inheritance

import type { Constraints, Context, Dependencies, Procedures, Triggers } from './types';

export interface MergeOptions {
  respectPrecedence?: boolean;
  mergeStrategies?: {
    constraints?: 'union' | 'intersection' | 'override';
    procedures?: 'merge' | 'override';
  };
}

export class ContextMerger {
  private options: Required<MergeOptions>;

  constructor(options?: MergeOptions) {
    this.options = {
      respectPrecedence: options?.respectPrecedence ?? true,
      mergeStrategies: {
        constraints: options?.mergeStrategies?.constraints ?? 'union',
        procedures: options?.mergeStrategies?.procedures ?? 'merge',
      },
    };
  }

  /**
   * Merge multiple contexts into a single context
   * Higher precedence contexts override lower precedence ones
   */
  merge(contexts: Context[]): Context {
    if (contexts.length === 0) {
      throw new Error('No contexts to merge');
    }

    if (contexts.length === 1) {
      return contexts[0];
    }

    // Sort by precedence if needed (higher precedence first)
    const sortedContexts = this.options.respectPrecedence
      ? [...contexts].sort((a, b) => {
          const aPrecedence = a['@context'].precedence ?? 0;
          const bPrecedence = b['@context'].precedence ?? 0;
          return bPrecedence - aPrecedence;
        })
      : contexts;

    // Start with the highest precedence context as base
    const merged: Context = JSON.parse(JSON.stringify(sortedContexts[0]));

    // Update the ID to indicate it's merged
    merged['@context'].id = sortedContexts.map((c) => c['@context'].id).join('+');

    // Merge remaining contexts
    for (let i = 1; i < sortedContexts.length; i++) {
      this.mergeInto(merged, sortedContexts[i]);
    }

    return merged;
  }

  /**
   * Merge source context into target context
   */
  private mergeInto(target: Context, source: Context): void {
    // Merge constraints
    if (source['!constraints']) {
      if (!target['!constraints']) {
        target['!constraints'] = {};
      }
      this.mergeConstraints(target['!constraints'], source['!constraints']);
    }

    // Merge procedures
    if (source['~procedures']) {
      if (!target['~procedures']) {
        target['~procedures'] = {};
      }
      this.mergeProcedures(target['~procedures'], source['~procedures']);
    }

    // Merge triggers (union)
    if (source['&triggers']) {
      if (!target['&triggers']) {
        target['&triggers'] = {};
      }
      this.mergeTriggers(target['&triggers'], source['&triggers']);
    }

    // Merge dependencies (union)
    if (source['>dependencies']) {
      if (!target['>dependencies']) {
        target['>dependencies'] = {};
      }
      this.mergeDependencies(target['>dependencies'], source['>dependencies']);
    }

    // Emit directives - keep highest priority
    if (source['@emit']) {
      if (
        !target['@emit'] ||
        (source['@emit'].priority &&
          this.getPriorityLevel(source['@emit'].priority) >
            this.getPriorityLevel(target['@emit'].priority))
      ) {
        target['@emit'] = source['@emit'];
      }
    }

    // Unload spec - keep most restrictive
    if (source['@unload']) {
      if (!target['@unload']) {
        target['@unload'] = source['@unload'];
      }
    }
  }

  /**
   * Merge constraints based on strategy
   */
  private mergeConstraints(target: Constraints, source: Constraints): void {
    // Note: strategy could be used for different merge behaviors in the future
    // const strategy = this.options.mergeStrategies.constraints;

    // Never constraints - always union (never relax)
    if (source.never) {
      if (!target.never) {
        target.never = [];
      }
      const neverSet = new Set([...target.never, ...source.never]);
      target.never = Array.from(neverSet);
    }

    // Always constraints - always union (never relax)
    if (source.always) {
      if (!target.always) {
        target.always = [];
      }
      const alwaysSet = new Set([...target.always, ...source.always]);
      target.always = Array.from(alwaysSet);
    }

    // Threshold - keep most restrictive (lowest values)
    if (source.threshold) {
      if (target.threshold) {
        target.threshold.loc = Math.min(target.threshold.loc, source.threshold.loc);
        if (source.threshold.files !== undefined) {
          target.threshold.files =
            target.threshold.files !== undefined
              ? Math.min(target.threshold.files, source.threshold.files)
              : source.threshold.files;
        }
        // Keep most restrictive action
        if (source.threshold.action) {
          const actionPriority = { abort: 3, pause: 2, warn: 1 };
          const targetPriority = actionPriority[target.threshold.action ?? 'warn'];
          const sourcePriority = actionPriority[source.threshold.action];
          if (sourcePriority > targetPriority) {
            target.threshold.action = source.threshold.action;
          }
        }
      } else {
        target.threshold = source.threshold;
      }
    }
  }

  /**
   * Merge procedures based on strategy
   */
  private mergeProcedures(target: Procedures, source: Procedures): void {
    const strategy = this.options.mergeStrategies.procedures;

    if (strategy === 'override') {
      // Override: source procedures replace target procedures
      Object.assign(target, source);
    } else {
      // Merge: combine procedures, source overrides conflicts
      for (const [name, procedure] of Object.entries(source)) {
        if (target[name]) {
          // Merge individual procedure
          const mergedPre = this.mergeSteps(target[name].pre, procedure.pre);
          const mergedSteps = this.mergeSteps(target[name].steps, procedure.steps);
          const mergedPost = this.mergeSteps(target[name].post, procedure.post);

          target[name] = {
            ...target[name],
            ...procedure,
            // Only set if defined
            ...(mergedPre !== undefined && { pre: mergedPre }),
            steps: mergedSteps ?? target[name].steps,
            ...(mergedPost !== undefined && { post: mergedPost }),
            validate: this.mergeValidation(target[name].validate, procedure.validate),
          };
        } else {
          target[name] = procedure;
        }
      }
    }
  }

  /**
   * Merge procedure steps
   */
  private mergeSteps(
    target?: string[] | Record<string, string>,
    source?: string[] | Record<string, string>
  ): string[] | Record<string, string> | undefined {
    if (!source) {
      return target;
    }
    if (!target) {
      return source;
    }

    // Both arrays - concatenate unique
    if (Array.isArray(target) && Array.isArray(source)) {
      return Array.from(new Set([...target, ...source]));
    }

    // Both objects - merge
    if (!Array.isArray(target) && !Array.isArray(source)) {
      return { ...target, ...source };
    }

    // Mixed types - prefer source type
    return source;
  }

  /**
   * Merge validation arrays
   */
  private mergeValidation(target?: string[], source?: string[]): string[] | undefined {
    if (!source) {
      return target;
    }
    if (!target) {
      return source;
    }
    return Array.from(new Set([...target, ...source]));
  }

  /**
   * Merge triggers (union)
   */
  private mergeTriggers(target: Triggers, source: Triggers): void {
    // Merge paths
    if (source.paths) {
      if (!target.paths) {
        target.paths = source.paths;
      } else if (!Array.isArray(target.paths) && !Array.isArray(source.paths)) {
        // Both are PathTrigger objects
        const targetPaths = target.paths;
        const sourcePaths = source.paths;

        // Merge include arrays
        if (sourcePaths.include) {
          targetPaths.include = Array.from(
            new Set([...(targetPaths.include ?? []), ...sourcePaths.include])
          );
        }

        // Merge exclude arrays
        if (sourcePaths.exclude) {
          targetPaths.exclude = Array.from(
            new Set([...(targetPaths.exclude ?? []), ...sourcePaths.exclude])
          );
        }
      } else if (Array.isArray(source.paths) && !Array.isArray(target.paths)) {
        // Convert source array to object format and merge
        const targetPaths = target.paths;
        targetPaths.include = Array.from(
          new Set([...(targetPaths.include ?? []), ...source.paths])
        );
      }
    }

    // Similar merging for imports, patterns, keywords, requires
    // For brevity, using Object.assign for the rest
    if (source.imports) {
      target.imports = target.imports ? { ...target.imports, ...source.imports } : source.imports;
    }
    if (source.patterns) {
      target.patterns = target.patterns
        ? { ...target.patterns, ...source.patterns }
        : source.patterns;
    }
    if (source.keywords) {
      target.keywords = target.keywords
        ? { ...target.keywords, ...source.keywords }
        : source.keywords;
    }
    if (source.requires) {
      target.requires = target.requires
        ? { ...target.requires, ...source.requires }
        : source.requires;
    }
  }

  /**
   * Merge dependencies (union)
   */
  private mergeDependencies(target: Dependencies, source: Dependencies): void {
    if (source.adrs) {
      if (target.adrs) {
        // Merge always arrays
        if (source.adrs.always) {
          target.adrs.always = Array.from(
            new Set([...(target.adrs.always ?? []), ...source.adrs.always])
          );
        }
        // Merge conditional arrays
        if (source.adrs.conditional) {
          target.adrs.conditional = [
            ...(target.adrs.conditional ?? []),
            ...source.adrs.conditional,
          ];
        }
      } else {
        target.adrs = source.adrs;
      }
    }

    if (source.domains) {
      target.domains = Array.from(new Set([...(target.domains ?? []), ...source.domains]));
    }
  }

  /**
   * Get numeric priority level
   */
  private getPriorityLevel(priority?: string): number {
    const levels: Record<string, number> = {
      critical: 4,
      high: 3,
      normal: 2,
      low: 1,
    };
    return levels[priority ?? 'normal'] ?? 2;
  }
}
