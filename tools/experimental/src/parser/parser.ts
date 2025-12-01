// Dynamic Context Language Parser
// Transforms YAML strings into AST following the EBNF grammar

import * as yaml from 'yaml';
import type {
  AST,
  ConstraintsNode,
  ContextBodyNode,
  ContextFileNode,
  ContextHeaderNode,
  DependenciesNode,
  EmitDirectivesNode,
  InheritanceNode,
  ProceduresNode,
  TriggersNode,
  UnloadSpecNode,
} from './ast';
import { ParseError } from './ast';

/**
 * Parse a YAML string into an AST following the Dynamic Context Language grammar
 * @param yamlString - The YAML content to parse
 * @returns The parsed AST
 * @throws ParseError if the YAML is invalid or doesn't match the grammar
 */
export function parse(yamlString: string): AST {
  try {
    // Parse YAML to raw object
    const rawData = yaml.parse(yamlString);

    if (!rawData || typeof rawData !== 'object') {
      throw new ParseError('Invalid YAML: must be an object');
    }

    // Validate required @context field
    if (!rawData['@context']) {
      throw new ParseError('Missing required @context header');
    }

    // Parse header
    const header = parseContextHeader(rawData['@context']);

    // Parse body
    const body = parseContextBody(rawData);

    // Return complete AST
    const ast: ContextFileNode = {
      type: 'ContextFile',
      header,
      body,
    };

    return ast;
  } catch (error) {
    if (error instanceof ParseError) {
      throw error;
    }
    if (error instanceof yaml.YAMLParseError) {
      throw new ParseError(`YAML parse error: ${error.message}`);
    }
    throw new ParseError(`Unexpected parse error: ${error}`);
  }
}

/**
 * Parse the @context header
 */
function parseContextHeader(headerData: any): ContextHeaderNode {
  if (!headerData || typeof headerData !== 'object') {
    throw new ParseError('@context must be an object');
  }

  // Extract type and id
  const { type, id, ...metadata } = headerData;

  if (!type) {
    throw new ParseError('@context missing required "type" field');
  }

  if (!id) {
    throw new ParseError('@context missing required "id" field');
  }

  // Validate context type
  const validTypes = ['root', 'domain', 'feature', 'adr'];
  if (!validTypes.includes(type)) {
    throw new ParseError(`Invalid context type: ${type}. Must be one of: ${validTypes.join(', ')}`);
  }

  return {
    type: 'ContextHeader',
    id: String(id),
    contextType: type as 'root' | 'domain' | 'feature' | 'adr',
    metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
  };
}

/**
 * Parse the context body
 */
function parseContextBody(rawData: any): ContextBodyNode {
  const body: ContextBodyNode = {
    type: 'ContextBody',
  };

  // Parse inheritance
  if ('^inherit' in rawData) {
    body.inheritance = parseInheritance(rawData['^inherit']);
  }

  // Parse constraints
  if ('!constraints' in rawData) {
    body.constraints = parseConstraints(rawData['!constraints']);
  }

  // Parse procedures
  if ('~procedures' in rawData) {
    body.procedures = parseProcedures(rawData['~procedures']);
  }

  // Parse triggers
  if ('&triggers' in rawData) {
    body.triggers = parseTriggers(rawData['&triggers']);
  }

  // Parse emit directives
  if ('@emit' in rawData) {
    body.emitDirectives = parseEmitDirectives(rawData['@emit']);
  }

  // Parse dependencies
  if ('>dependencies' in rawData) {
    body.dependencies = parseDependencies(rawData['>dependencies']);
  }

  // Parse unload specification
  if ('@unload' in rawData) {
    body.unloadSpec = parseUnloadSpec(rawData['@unload']);
  }

  return body;
}

/**
 * Parse inheritance (^inherit)
 */
function parseInheritance(data: any): InheritanceNode {
  if (typeof data === 'string') {
    return {
      type: 'Inheritance',
      value: data,
    };
  }

  if (Array.isArray(data)) {
    return {
      type: 'Inheritance',
      value: data.map(String),
    };
  }

  throw new ParseError('^inherit must be a string or array of strings');
}

/**
 * Parse constraints (!constraints)
 */
function parseConstraints(data: any): ConstraintsNode {
  if (!data || typeof data !== 'object') {
    throw new ParseError('!constraints must be an object');
  }

  const constraints: ConstraintsNode = {
    type: 'Constraints',
  };

  if ('never' in data) {
    if (!Array.isArray(data.never)) {
      throw new ParseError('!constraints.never must be an array');
    }
    constraints.never = data.never.map(String);
  }

  if ('always' in data) {
    if (!Array.isArray(data.always)) {
      throw new ParseError('!constraints.always must be an array');
    }
    constraints.always = data.always.map(String);
  }

  if ('threshold' in data) {
    const threshold = data.threshold;
    if (!threshold || typeof threshold !== 'object') {
      throw new ParseError('!constraints.threshold must be an object');
    }
    if (typeof threshold.loc !== 'number') {
      throw new ParseError('!constraints.threshold.loc must be a number');
    }

    constraints.threshold = {
      loc: threshold.loc,
    };

    if ('files' in threshold) {
      if (typeof threshold.files !== 'number') {
        throw new ParseError('!constraints.threshold.files must be a number');
      }
      constraints.threshold.files = threshold.files;
    }

    if ('action' in threshold) {
      const validActions = ['abort', 'warn', 'pause'];
      if (!validActions.includes(threshold.action)) {
        throw new ParseError(`Invalid threshold action: ${threshold.action}`);
      }
      constraints.threshold.action = threshold.action as 'abort' | 'warn' | 'pause';
    }
  }

  return constraints;
}

/**
 * Parse procedures (~procedures)
 */
function parseProcedures(data: any): ProceduresNode {
  if (!data || typeof data !== 'object') {
    throw new ParseError('~procedures must be an object');
  }

  const procedures: ProceduresNode = {
    type: 'Procedures',
    procedures: {},
  };

  for (const [name, spec] of Object.entries(data)) {
    if (!spec || typeof spec !== 'object') {
      throw new ParseError(`Procedure ${name} must be an object`);
    }

    const procSpec = spec as any;

    if (!('steps' in procSpec)) {
      throw new ParseError(`Procedure ${name} missing required "steps" field`);
    }

    procedures.procedures[name] = {
      steps: parseSteps(procSpec.steps),
    };

    if ('pre' in procSpec) {
      procedures.procedures[name].pre = parseSteps(procSpec.pre);
    }

    if ('post' in procSpec) {
      procedures.procedures[name].post = parseSteps(procSpec.post);
    }

    if ('validate' in procSpec) {
      if (!Array.isArray(procSpec.validate)) {
        throw new ParseError(`Procedure ${name}.validate must be an array`);
      }
      procedures.procedures[name].validate = procSpec.validate.map(String);
    }
  }

  return procedures;
}

/**
 * Parse procedure steps
 */
function parseSteps(steps: any): string[] | Record<string, string> {
  if (Array.isArray(steps)) {
    return steps.map(String);
  }

  if (steps && typeof steps === 'object') {
    const result: Record<string, string> = {};
    for (const [key, value] of Object.entries(steps)) {
      result[key] = String(value);
    }
    return result;
  }

  throw new ParseError('Steps must be an array or object');
}

/**
 * Parse triggers (&triggers)
 */
function parseTriggers(data: any): TriggersNode {
  if (!data || typeof data !== 'object') {
    throw new ParseError('&triggers must be an object');
  }

  const triggers: TriggersNode = {
    type: 'Triggers',
  };

  // Parse paths trigger
  if ('paths' in data) {
    const paths = data.paths;
    if (Array.isArray(paths)) {
      triggers.paths = paths.map(String);
    } else if (paths && typeof paths === 'object') {
      triggers.paths = {};
      if ('include' in paths) {
        if (!Array.isArray(paths.include)) {
          throw new ParseError('paths.include must be an array');
        }
        triggers.paths.include = paths.include.map(String);
      }
      if ('exclude' in paths) {
        if (!Array.isArray(paths.exclude)) {
          throw new ParseError('paths.exclude must be an array');
        }
        triggers.paths.exclude = paths.exclude.map(String);
      }
    } else {
      throw new ParseError('paths must be an array or object');
    }
  }

  // Parse imports trigger
  if ('imports' in data) {
    const imports = data.imports;
    if (Array.isArray(imports)) {
      triggers.imports = imports.map(String);
    } else if (imports && typeof imports === 'object') {
      triggers.imports = {};
      if ('packages' in imports) {
        if (!Array.isArray(imports.packages)) {
          throw new ParseError('imports.packages must be an array');
        }
        triggers.imports.packages = imports.packages.map(String);
      }
      if ('local' in imports) {
        if (!Array.isArray(imports.local)) {
          throw new ParseError('imports.local must be an array');
        }
        triggers.imports.local = imports.local.map(String);
      }
    } else {
      throw new ParseError('imports must be an array or object');
    }
  }

  // Parse patterns trigger
  if ('patterns' in data) {
    const patterns = data.patterns;
    if (!patterns || typeof patterns !== 'object') {
      throw new ParseError('patterns must be an object');
    }
    triggers.patterns = {};
    if ('functions' in patterns) {
      if (!Array.isArray(patterns.functions)) {
        throw new ParseError('patterns.functions must be an array');
      }
      triggers.patterns.functions = patterns.functions.map(String);
    }
    if ('classes' in patterns) {
      if (!Array.isArray(patterns.classes)) {
        throw new ParseError('patterns.classes must be an array');
      }
      triggers.patterns.classes = patterns.classes.map(String);
    }
    if ('regex' in patterns) {
      if (!Array.isArray(patterns.regex)) {
        throw new ParseError('patterns.regex must be an array');
      }
      triggers.patterns.regex = patterns.regex.map(String);
    }
  }

  // Parse keywords trigger
  if ('keywords' in data) {
    const keywords = data.keywords;
    if (Array.isArray(keywords)) {
      triggers.keywords = keywords.map(String);
    } else if (keywords && typeof keywords === 'object') {
      triggers.keywords = {};
      if ('strong' in keywords) {
        if (!Array.isArray(keywords.strong)) {
          throw new ParseError('keywords.strong must be an array');
        }
        triggers.keywords.strong = keywords.strong.map(String);
      }
      if ('weak' in keywords) {
        if (!Array.isArray(keywords.weak)) {
          throw new ParseError('keywords.weak must be an array');
        }
        triggers.keywords.weak = keywords.weak.map(String);
      }
    } else {
      throw new ParseError('keywords must be an array or object');
    }
  }

  // Parse requires trigger
  if ('requires' in data) {
    const requires = data.requires;
    if (!requires || typeof requires !== 'object') {
      throw new ParseError('requires must be an object');
    }
    if (!Array.isArray(requires.domains)) {
      throw new ParseError('requires.domains must be an array');
    }
    triggers.requires = {
      domains: requires.domains.map(String),
    };
    if ('lazy' in requires) {
      if (!Array.isArray(requires.lazy)) {
        throw new ParseError('requires.lazy must be an array');
      }
      triggers.requires.lazy = requires.lazy.map(String);
    }
  }

  return triggers;
}

/**
 * Parse emit directives (@emit)
 */
function parseEmitDirectives(data: any): EmitDirectivesNode {
  if (!data || typeof data !== 'object') {
    throw new ParseError('@emit must be an object');
  }

  const emit: EmitDirectivesNode = {
    type: 'EmitDirectives',
  };

  if ('position' in data) {
    if (!Array.isArray(data.position)) {
      throw new ParseError('@emit.position must be an array');
    }
    emit.position = data.position.map((pos: any) => {
      if (pos === 'start' || pos === 'end') {
        return pos;
      }
      if (typeof pos === 'number') {
        return pos;
      }
      throw new ParseError('Invalid position value');
    });
  }

  if ('repeat' in data) {
    if (typeof data.repeat !== 'number') {
      throw new ParseError('@emit.repeat must be a number');
    }
    emit.repeat = data.repeat;
  }

  if ('priority' in data) {
    const validPriorities = ['critical', 'high', 'normal', 'low'];
    if (!validPriorities.includes(data.priority)) {
      throw new ParseError(`Invalid priority: ${data.priority}`);
    }
    emit.priority = data.priority as 'critical' | 'high' | 'normal' | 'low';
  }

  if ('mode' in data) {
    const validModes = ['critical', 'normal', 'verbose'];
    if (!validModes.includes(data.mode)) {
      throw new ParseError(`Invalid mode: ${data.mode}`);
    }
    emit.mode = data.mode as 'critical' | 'normal' | 'verbose';
  }

  return emit;
}

/**
 * Parse dependencies (>dependencies)
 */
function parseDependencies(data: any): DependenciesNode {
  if (!data || typeof data !== 'object') {
    throw new ParseError('>dependencies must be an object');
  }

  const deps: DependenciesNode = {
    type: 'Dependencies',
  };

  if ('adrs' in data) {
    const adrs = data.adrs;
    if (!adrs || typeof adrs !== 'object') {
      throw new ParseError('adrs must be an object');
    }
    if (!Array.isArray(adrs.always)) {
      throw new ParseError('adrs.always must be an array');
    }

    deps.adrs = {
      always: adrs.always.map(String),
    };

    if ('conditional' in adrs) {
      if (!Array.isArray(adrs.conditional)) {
        throw new ParseError('adrs.conditional must be an array');
      }
      deps.adrs.conditional = adrs.conditional.map((cond: any) => {
        if (!cond || typeof cond !== 'object') {
          throw new ParseError('conditional item must be an object');
        }
        if (!cond.when || typeof cond.when !== 'string') {
          throw new ParseError('conditional.when must be a string');
        }
        if (!Array.isArray(cond.load)) {
          throw new ParseError('conditional.load must be an array');
        }
        return {
          when: cond.when,
          load: cond.load.map(String),
        };
      });
    }
  }

  if ('domains' in data) {
    if (!Array.isArray(data.domains)) {
      throw new ParseError('domains must be an array');
    }
    deps.domains = data.domains.map(String);
  }

  return deps;
}

/**
 * Parse unload specification (@unload)
 */
function parseUnloadSpec(data: any): UnloadSpecNode {
  if (!data || typeof data !== 'object') {
    throw new ParseError('@unload must be an object');
  }

  if (!data.strategy) {
    throw new ParseError('@unload missing required "strategy" field');
  }

  const validStrategies = ['LRU', 'LFU', 'FIFO', 'priority'];
  if (!validStrategies.includes(data.strategy)) {
    throw new ParseError(`Invalid unload strategy: ${data.strategy}`);
  }

  const unload: UnloadSpecNode = {
    type: 'UnloadSpec',
    strategy: data.strategy as 'LRU' | 'LFU' | 'FIFO' | 'priority',
  };

  if ('protected' in data) {
    if (!Array.isArray(data.protected)) {
      throw new ParseError('@unload.protected must be an array');
    }
    unload.protected = data.protected.map(String);
  }

  if ('conditions' in data) {
    if (!Array.isArray(data.conditions)) {
      throw new ParseError('@unload.conditions must be an array');
    }
    unload.conditions = data.conditions.map((cond: any) => {
      if (!cond || typeof cond !== 'object') {
        throw new ParseError('condition must be an object');
      }
      const result: any = {};
      if ('idle_turns' in cond) {
        if (typeof cond.idle_turns !== 'number') {
          throw new ParseError('idle_turns must be a number');
        }
        result.idle_turns = cond.idle_turns;
      }
      if ('token_pressure' in cond) {
        if (typeof cond.token_pressure !== 'number') {
          throw new ParseError('token_pressure must be a number');
        }
        result.token_pressure = cond.token_pressure;
      }
      if ('context_switch' in cond) {
        if (typeof cond.context_switch !== 'boolean') {
          throw new ParseError('context_switch must be a boolean');
        }
        result.context_switch = cond.context_switch;
      }
      return result;
    });
  }

  if ('retain' in data) {
    const retain = data.retain;
    if (!retain || typeof retain !== 'object') {
      throw new ParseError('@unload.retain must be an object');
    }
    if (typeof retain.constraints !== 'boolean') {
      throw new ParseError('retain.constraints must be a boolean');
    }
    unload.retain = {
      constraints: retain.constraints,
    };
    if ('procedures' in retain) {
      if (typeof retain.procedures !== 'boolean') {
        throw new ParseError('retain.procedures must be a boolean');
      }
      unload.retain.procedures = retain.procedures;
    }
  }

  return unload;
}
