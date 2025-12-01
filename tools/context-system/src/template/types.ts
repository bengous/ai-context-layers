export type Mode = 'symlink' | 'imports';

export type GeneratorOptions = {
  mode?: Mode | string;
  check?: boolean;
  prune?: boolean;
  scaffold?: boolean;
  domainFilters?: string[];
  bulk?: boolean;
  dryRun?: boolean;
  force?: boolean;
  generateRules?: boolean;
  symlinkBulk?: boolean;
  cursorRulesCore?: boolean;
  changedOnly?: boolean;
  doctor?: boolean;
};

export type DomainEntry = {
  rel: string;
  ruleKey: string;
  path: string;
};

export type RuleFrontMatter = {
  description: string;
  alwaysApply: boolean;
  globs?: string[];
};

export interface Guardrails {
  precedence: unknown;
  thresholds: unknown;
  critical_echo: unknown;
  policy: unknown;
  version: string | number | unknown;
  [key: string]: unknown;
}

export type DomainDocMeta = {
  description: string;
  globs: string[];
  tags?: string[]; // V5: flexible categorization
  load?: 'AUTO' | 'DEFER' | 'STOP'; // V5: load condition
};

export type ValidationIssue =
  | {
      kind: 'root';
      code: 'missing-guardrails' | 'guardrails-missing-key';
      detail: string; // message tail
    }
  | {
      kind: 'domain';
      file: string; // repo-relative path
      code: 'missing-description' | 'missing-globs' | 'forbidden-glob';
      glob?: string; // present when code === 'forbidden-glob'
      detail: string; // message tail
    };

export type CheckResult = {
  drift: string[]; // repo-relative rule paths with drift
  sizeWarnings: string[]; // repo-relative rule paths > 1024 bytes
};

export type PrunePlan = {
  pruned: string[]; // repo-relative paths removed
};
