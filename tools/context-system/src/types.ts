/**
 * Simplified type definitions for Context System
 */

/**
 * Structure of a context.ai file
 */
export interface ContextAIFile {
  domain: string;
  description: string;
  load_if: string[];
  pathways: {
    parent?: string;
    immediate: string[];
    deep?: string[];
  };
  metadata?: {
    tags?: string[];
    maintainers?: string[];
    priority?: string;
    [key: string]: unknown;
  };
}

/**
 * A loaded file with metadata
 */
export interface LoadedFile {
  path: string;
  content: string;
  size: number;
  tokens: number;
}

// Keep these for backward compatibility with template system
export interface CheckResult {
  drift: string[];
  sizeWarnings: string[];
}

export interface PrunePlan {
  pruned: string[];
}

export interface GeneratorOptions {
  mode?: string;
  check?: boolean;
  prune?: boolean;
  scaffold?: string;
  domainFilters?: string[];
  bulk?: boolean;
  dryRun?: boolean;
  force?: boolean;
  generateRules?: boolean;
  symlinkBulk?: boolean;
  cursorRulesCore?: boolean;
  changedOnly?: boolean;
  doctor?: boolean;
}
