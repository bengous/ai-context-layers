// Parser module - YAML to AST transformation
// Implements Phase 1 of the Dynamic Context Language compiler

export type {
  AST,
  ASTNode,
  ConstraintsNode,
  ContextBodyNode,
  ContextFileNode,
  ContextHeaderNode,
  DependenciesNode,
  EmitDirectivesNode,
  ImportTriggerSpec,
  InheritanceNode,
  KeywordTriggerSpec,
  NodeType,
  PathTriggerSpec,
  PatternTriggerSpec,
  ProcedureSpec,
  ProceduresNode,
  RequireTriggerSpec,
  TriggersNode,
  UnloadSpecNode,
} from './ast';
export { ParseError } from './ast';
export { parse } from './parser';

import type { AST } from './ast';
// Re-export ContextParser from types for compatibility
import { parse } from './parser';

export class ContextParser {
  parse(yaml: string): AST {
    // Parse YAML to AST
    const ast: AST = parse(yaml);
    return ast;
  }
}
