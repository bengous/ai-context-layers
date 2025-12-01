/**
 * Context System - Simplified AI-controlled context management
 *
 * Core principle: AI agents find, read, and selectively load contexts
 */

// Core exports - simplified
export {
  ContextFinder,
  ContextGenerator,
  ContextLoader,
  ContextReader,
  type LoadedFile,
  validateFrontmatter,
  validateStructure,
} from './core/index.js';

// MCP exports
export { ContextTools } from './mcp/context-tools.js';
export { startMCPServer } from './mcp/server.js';
export { runCheck } from './template/commands/check.js';
export { runDoctor } from './template/commands/doctor.js';
// Template engine exports (for symlink generation)
export { executeGenerate } from './template/commands/generate.js';
export { listADRs } from './template/commands/list-adrs.js';
export { runPrune } from './template/commands/prune.js';
export { mainValidate } from './template/commands/validate.js';

// Types
export type * from './types.js';

// Utility exports
export * from './utils/index.js';
