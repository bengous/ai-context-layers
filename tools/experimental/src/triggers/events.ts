// Event types and factory functions for the trigger engine

export enum EventType {
  PATH_ACCESS = 'PATH_ACCESS',
  IMPORT_DETECTED = 'IMPORT_DETECTED',
  FUNCTION_CALL = 'FUNCTION_CALL',
  CODE_PATTERN = 'CODE_PATTERN',
  KEYWORD_COUNT = 'KEYWORD_COUNT',
  ERROR_TYPE = 'ERROR_TYPE',
  TASK_INTENT = 'TASK_INTENT',
  IDLE_TURNS = 'IDLE_TURNS',
  TOKEN_PRESSURE = 'TOKEN_PRESSURE',
  CONTEXT_SWITCH = 'CONTEXT_SWITCH',
  PATH_EXIT = 'PATH_EXIT',
}

export interface BaseEvent {
  type: EventType;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

export interface PathAccessEvent extends BaseEvent {
  type: EventType.PATH_ACCESS;
  filePath: string;
}

export interface ImportDetectedEvent extends BaseEvent {
  type: EventType.IMPORT_DETECTED;
  packageName: string;
  isLocal?: boolean;
}

export interface FunctionCallEvent extends BaseEvent {
  type: EventType.FUNCTION_CALL;
  functionName: string;
  arguments?: unknown[];
}

export interface CodePatternEvent extends BaseEvent {
  type: EventType.CODE_PATTERN;
  pattern: string;
  match: string;
  isRegex?: boolean;
}

export interface KeywordCountEvent extends BaseEvent {
  type: EventType.KEYWORD_COUNT;
  keyword: string;
  count: number;
  context?: string;
}

export interface ErrorTypeEvent extends BaseEvent {
  type: EventType.ERROR_TYPE;
  errorType: string;
  message: string;
  stack?: string;
}

export interface TaskIntentEvent extends BaseEvent {
  type: EventType.TASK_INTENT;
  intent: string;
  confidence?: number;
}

export interface IdleTurnsEvent extends BaseEvent {
  type: EventType.IDLE_TURNS;
  contextId: string;
  turns: number;
}

export interface TokenPressureEvent extends BaseEvent {
  type: EventType.TOKEN_PRESSURE;
  usageRatio: number;
  currentTokens: number;
  maxTokens: number;
}

export interface ContextSwitchEvent extends BaseEvent {
  type: EventType.CONTEXT_SWITCH;
  from: string;
  to: string;
}

export interface PathExitEvent extends BaseEvent {
  type: EventType.PATH_EXIT;
  contextId: string;
  currentPath: string;
  triggerPaths: string[];
}

export type TriggerEvent =
  | PathAccessEvent
  | ImportDetectedEvent
  | FunctionCallEvent
  | CodePatternEvent
  | KeywordCountEvent
  | ErrorTypeEvent
  | TaskIntentEvent
  | IdleTurnsEvent
  | TokenPressureEvent
  | ContextSwitchEvent
  | PathExitEvent;

// Event factory functions
export function createPathAccessEvent(filePath: string): PathAccessEvent {
  return {
    type: EventType.PATH_ACCESS,
    filePath,
    timestamp: Date.now(),
  };
}

export function createImportDetectedEvent(
  packageName: string,
  isLocal = false
): ImportDetectedEvent {
  return {
    type: EventType.IMPORT_DETECTED,
    packageName,
    isLocal,
    timestamp: Date.now(),
  };
}

export function createFunctionCallEvent(functionName: string, args?: unknown[]): FunctionCallEvent {
  return {
    type: EventType.FUNCTION_CALL,
    functionName,
    arguments: args,
    timestamp: Date.now(),
  };
}

export function createCodePatternEvent(
  pattern: string,
  match: string,
  isRegex = false
): CodePatternEvent {
  return {
    type: EventType.CODE_PATTERN,
    pattern,
    match,
    isRegex,
    timestamp: Date.now(),
  };
}

export function createKeywordCountEvent(
  keyword: string,
  count: number,
  context?: string
): KeywordCountEvent {
  return {
    type: EventType.KEYWORD_COUNT,
    keyword,
    count,
    context,
    timestamp: Date.now(),
  };
}

export function createErrorTypeEvent(
  errorType: string,
  message: string,
  stack?: string
): ErrorTypeEvent {
  return {
    type: EventType.ERROR_TYPE,
    errorType,
    message,
    stack,
    timestamp: Date.now(),
  };
}

export function createTaskIntentEvent(intent: string, confidence?: number): TaskIntentEvent {
  return {
    type: EventType.TASK_INTENT,
    intent,
    confidence,
    timestamp: Date.now(),
  };
}

export function createIdleTurnsEvent(contextId: string, turns: number): IdleTurnsEvent {
  return {
    type: EventType.IDLE_TURNS,
    contextId,
    turns,
    timestamp: Date.now(),
  };
}

export function createTokenPressureEvent(
  usageRatio: number,
  currentTokens: number,
  maxTokens: number
): TokenPressureEvent {
  return {
    type: EventType.TOKEN_PRESSURE,
    usageRatio,
    currentTokens,
    maxTokens,
    timestamp: Date.now(),
  };
}

export function createContextSwitchEvent(from: string, to: string): ContextSwitchEvent {
  return {
    type: EventType.CONTEXT_SWITCH,
    from,
    to,
    timestamp: Date.now(),
  };
}

export function createPathExitEvent(
  contextId: string,
  currentPath: string,
  triggerPaths: string[]
): PathExitEvent {
  return {
    type: EventType.PATH_EXIT,
    contextId,
    currentPath,
    triggerPaths,
    timestamp: Date.now(),
  };
}

// Event validation
export function validateEvent(event: unknown): event is TriggerEvent {
  if (!event || typeof event !== 'object') {
    return false;
  }

  const e = event as Record<string, unknown>;

  if (!e.type || !Object.values(EventType).includes(e.type as EventType)) {
    return false;
  }

  if (typeof e.timestamp !== 'number') {
    return false;
  }

  // Type-specific validation
  switch (e.type) {
    case EventType.PATH_ACCESS:
      return typeof (e as { filePath?: unknown }).filePath === 'string';

    case EventType.IMPORT_DETECTED:
      return typeof (e as { packageName?: unknown }).packageName === 'string';

    case EventType.FUNCTION_CALL:
      return typeof (e as { functionName?: unknown }).functionName === 'string';

    case EventType.CODE_PATTERN:
      return (
        typeof (e as { pattern?: unknown }).pattern === 'string' &&
        typeof (e as { match?: unknown }).match === 'string'
      );

    case EventType.KEYWORD_COUNT:
      return (
        typeof (e as { keyword?: unknown }).keyword === 'string' &&
        typeof (e as { count?: unknown }).count === 'number'
      );

    case EventType.ERROR_TYPE:
      return (
        typeof (e as { errorType?: unknown }).errorType === 'string' &&
        typeof (e as { message?: unknown }).message === 'string'
      );

    case EventType.TASK_INTENT:
      return typeof (e as { intent?: unknown }).intent === 'string';

    case EventType.IDLE_TURNS:
      return (
        typeof (e as { contextId?: unknown }).contextId === 'string' &&
        typeof (e as { turns?: unknown }).turns === 'number'
      );

    case EventType.TOKEN_PRESSURE:
      return (
        typeof (e as { usageRatio?: unknown }).usageRatio === 'number' &&
        typeof (e as { currentTokens?: unknown }).currentTokens === 'number' &&
        typeof (e as { maxTokens?: unknown }).maxTokens === 'number'
      );

    case EventType.CONTEXT_SWITCH:
      return (
        typeof (e as { from?: unknown }).from === 'string' &&
        typeof (e as { to?: unknown }).to === 'string'
      );

    case EventType.PATH_EXIT:
      return (
        typeof (e as { contextId?: unknown }).contextId === 'string' &&
        typeof (e as { currentPath?: unknown }).currentPath === 'string' &&
        Array.isArray((e as { triggerPaths?: unknown }).triggerPaths as unknown[])
      );

    default:
      return false;
  }
}
