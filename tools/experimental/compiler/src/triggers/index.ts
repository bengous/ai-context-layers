// Trigger engine module - Pattern matching and event-condition-action rules

export type {
  ActionExecutor,
  BaseAction,
  CascadeLoadAction,
  LoadAction,
  TriggerAction,
  UnloadAction,
  UnloadAllAction,
  UnloadLRUAction,
} from './actions';
// Export actions
export {
  ActionType,
  CASCADE_RULES,
  createCascadeLoadAction,
  createLoadAction,
  createUnloadAction,
  createUnloadAllAction,
  createUnloadLRUAction,
  executeAction,
  PRIORITY_LEVELS,
  parseActionString,
  sortActionsByPriority,
  UNLOAD_PRIORITY_LEVELS,
} from './actions';
export type { TriggerEngineOptions, TriggerEngineStats, TriggerRule } from './engine';
// Export main engine
export { defaultTriggerEngine, TriggerEngine } from './engine';
export type {
  BaseEvent,
  CodePatternEvent,
  ContextSwitchEvent,
  ErrorTypeEvent,
  FunctionCallEvent,
  IdleTurnsEvent,
  ImportDetectedEvent,
  KeywordCountEvent,
  PathAccessEvent,
  PathExitEvent,
  TaskIntentEvent,
  TokenPressureEvent,
  TriggerEvent,
} from './events';
// Export events
export {
  createCodePatternEvent,
  createContextSwitchEvent,
  createErrorTypeEvent,
  createFunctionCallEvent,
  createIdleTurnsEvent,
  createImportDetectedEvent,
  createKeywordCountEvent,
  createPathAccessEvent,
  createPathExitEvent,
  createTaskIntentEvent,
  createTokenPressureEvent,
  EventType,
  validateEvent,
} from './events';
export type { MatchPattern, MatchResult } from './matcher';
// Export matcher
export { createPatternFromRule, PatternMatcher, parseMatchExpression } from './matcher';
