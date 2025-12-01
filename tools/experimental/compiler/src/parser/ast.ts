// AST Node Types for Dynamic Context Language
// Each node type corresponds to a production rule in the EBNF grammar

export type NodeType =
  | 'ContextFile'
  | 'ContextHeader'
  | 'ContextBody'
  | 'Inheritance'
  | 'Constraints'
  | 'Procedures'
  | 'Triggers'
  | 'EmitDirectives'
  | 'Dependencies'
  | 'UnloadSpec';

// Base AST Node
export interface ASTNode {
  type: NodeType;
  location?: {
    line: number;
    column: number;
  };
}

// Root node - represents entire context file
export interface ContextFileNode extends ASTNode {
  type: 'ContextFile';
  header: ContextHeaderNode;
  body: ContextBodyNode;
}

// Context header node - @context[id:type, ...]
export interface ContextHeaderNode extends ASTNode {
  type: 'ContextHeader';
  id: string;
  contextType: 'root' | 'domain' | 'feature' | 'adr';
  metadata?: Record<string, unknown>;
}

// Context body node - contains all body elements
export interface ContextBodyNode extends ASTNode {
  type: 'ContextBody';
  inheritance?: InheritanceNode;
  constraints?: ConstraintsNode;
  procedures?: ProceduresNode;
  triggers?: TriggersNode;
  emitDirectives?: EmitDirectivesNode;
  dependencies?: DependenciesNode;
  unloadSpec?: UnloadSpecNode;
}

// Inheritance node - ^inherit
export interface InheritanceNode extends ASTNode {
  type: 'Inheritance';
  value: string | string[];
}

// Constraints node - !constraints
export interface ConstraintsNode extends ASTNode {
  type: 'Constraints';
  never?: string[];
  always?: string[];
  threshold?: {
    loc: number;
    files?: number;
    action?: 'abort' | 'warn' | 'pause';
  };
}

// Procedures node - ~procedures
export interface ProceduresNode extends ASTNode {
  type: 'Procedures';
  procedures: Record<string, ProcedureSpec>;
}

export interface ProcedureSpec {
  pre?: string[] | Record<string, string>;
  steps: string[] | Record<string, string>;
  post?: string[] | Record<string, string>;
  validate?: string[];
}

// Triggers node - &triggers
export interface TriggersNode extends ASTNode {
  type: 'Triggers';
  paths?: PathTriggerSpec;
  imports?: ImportTriggerSpec;
  patterns?: PatternTriggerSpec;
  keywords?: KeywordTriggerSpec;
  requires?: RequireTriggerSpec;
}

export type PathTriggerSpec =
  | string[]
  | {
      include?: string[];
      exclude?: string[];
    };

export type ImportTriggerSpec =
  | string[]
  | {
      packages?: string[];
      local?: string[];
    };

export interface PatternTriggerSpec {
  functions?: string[];
  classes?: string[];
  regex?: string[];
}

export type KeywordTriggerSpec =
  | string[]
  | {
      strong?: string[];
      weak?: string[];
    };

export interface RequireTriggerSpec {
  domains: string[];
  lazy?: string[];
}

// Emit directives node - @emit
export interface EmitDirectivesNode extends ASTNode {
  type: 'EmitDirectives';
  position?: ('start' | 'end' | number)[];
  repeat?: number;
  priority?: 'critical' | 'high' | 'normal' | 'low';
  mode?: 'critical' | 'normal' | 'verbose';
}

// Dependencies node - >dependencies
export interface DependenciesNode extends ASTNode {
  type: 'Dependencies';
  adrs?: {
    always: string[];
    conditional?: Array<{
      when: string;
      load: string[];
    }>;
  };
  domains?: string[];
}

// Unload specification node - @unload
export interface UnloadSpecNode extends ASTNode {
  type: 'UnloadSpec';
  strategy: 'LRU' | 'LFU' | 'FIFO' | 'priority';
  protected?: string[];
  conditions?: Array<{
    idle_turns?: number;
    token_pressure?: number;
    context_switch?: boolean;
  }>;
  retain?: {
    constraints: boolean;
    procedures?: boolean;
  };
}

// Export main AST type
export type AST = ContextFileNode;

// Parser error class
export class ParseError extends Error {
  constructor(
    message: string,
    public line?: number,
    public column?: number
  ) {
    super(message);
    this.name = 'ParseError';
  }
}
