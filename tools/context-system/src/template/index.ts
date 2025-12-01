// Template Engine module exports

// Types
export type * from '../types.js';
export { runCheck } from './commands/check.js';
export { runDoctor } from './commands/doctor.js';
// Commands
export { executeGenerate } from './commands/generate.js';
export { listADRs } from './commands/list-adrs.js';
export { runMigrate } from './commands/migrate-v5.js';
export { runPrune } from './commands/prune.js';
export { mainValidate } from './commands/validate.js';
export { CORE_RULE_00_AI, CORE_RULE_E2E } from './core/core-rules.js';
// Core
export { includeOnlyBodyForDomain, ruleFrontMatter } from './core/rules-emitter.js';
export { scaffoldDomain } from './core/scaffold.js';
export { listAllDomainEntries } from './parsers/discover-domains.js';
export {
  computeShadowing,
  extractDescription,
  extractDomainDocMeta,
  extractYamlListInComment,
  validateGlobs,
} from './parsers/parse-domain.js';
// Parsers
export { parseGuardrailsFromRootAI } from './parsers/parse-guardrails.js';
