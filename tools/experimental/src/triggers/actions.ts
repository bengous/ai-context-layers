// Action types and execution functions for the trigger engine

export enum ActionType {
  LOAD = 'LOAD',
  UNLOAD = 'UNLOAD',
  CASCADE_LOAD = 'CASCADE_LOAD',
  UNLOAD_LRU = 'UNLOAD_LRU',
  UNLOAD_ALL = 'UNLOAD_ALL',
}

export interface BaseAction {
  type: ActionType;
  priority: number;
  metadata?: Record<string, unknown>;
}

export interface LoadAction extends BaseAction {
  type: ActionType.LOAD;
  contextId: string;
  contextType?: 'domain' | 'adr' | 'feature';
}

export interface UnloadAction extends BaseAction {
  type: ActionType.UNLOAD;
  contextId: string;
}

export interface CascadeLoadAction extends BaseAction {
  type: ActionType.CASCADE_LOAD;
  contextIds: string[];
}

export interface UnloadLRUAction extends BaseAction {
  type: ActionType.UNLOAD_LRU;
  except?: string[];
  count?: number;
}

export interface UnloadAllAction extends BaseAction {
  type: ActionType.UNLOAD_ALL;
  except?: string[];
}

export type TriggerAction =
  | LoadAction
  | UnloadAction
  | CascadeLoadAction
  | UnloadLRUAction
  | UnloadAllAction;

// Priority levels from specification
export const PRIORITY_LEVELS = {
  ROOT: Number.MAX_SAFE_INTEGER, // Always loaded
  SECURITY: 100,
  CURRENT_WORKING_DOMAIN: 90,
  TRIGGERED_DOMAIN: 80,
  DEPENDENT_DOMAIN: 70,
  ADR: 60,
  FEATURE: 50,
  DEFAULT: 40,
} as const;

// Unload priority (inverse of load priority)
export const UNLOAD_PRIORITY_LEVELS = {
  FEATURE: 10,
  ADR: 20,
  DEPENDENT_DOMAIN: 30,
  UNUSED_DOMAIN: 40,
  TRIGGERED_DOMAIN: 50,
  CURRENT_WORKING_DOMAIN: 60,
  SECURITY: Number.MAX_SAFE_INTEGER, // Never unload
  ROOT: Number.MAX_SAFE_INTEGER, // Never unload
} as const;

// Action factory functions
export function createLoadAction(
  contextId: string,
  priority: number = PRIORITY_LEVELS.DEFAULT,
  contextType?: 'domain' | 'adr' | 'feature'
): LoadAction {
  return {
    type: ActionType.LOAD,
    contextId,
    contextType,
    priority,
  };
}

export function createUnloadAction(
  contextId: string,
  priority: number = UNLOAD_PRIORITY_LEVELS.UNUSED_DOMAIN
): UnloadAction {
  return {
    type: ActionType.UNLOAD,
    contextId,
    priority,
  };
}

export function createCascadeLoadAction(
  contextIds: string[],
  priority: number = PRIORITY_LEVELS.DEPENDENT_DOMAIN
): CascadeLoadAction {
  return {
    type: ActionType.CASCADE_LOAD,
    contextIds,
    priority,
  };
}

export function createUnloadLRUAction(
  except?: string[],
  count?: number,
  priority: number = UNLOAD_PRIORITY_LEVELS.UNUSED_DOMAIN
): UnloadLRUAction {
  return {
    type: ActionType.UNLOAD_LRU,
    except,
    count,
    priority,
  };
}

export function createUnloadAllAction(
  except?: string[],
  priority: number = UNLOAD_PRIORITY_LEVELS.UNUSED_DOMAIN
): UnloadAllAction {
  return {
    type: ActionType.UNLOAD_ALL,
    except,
    priority,
  };
}

// Cascade loading rules from specification
export const CASCADE_RULES: Record<string, string[]> = {
  'auth:domain': ['security:domain'],
  'media:domain': ['storage:domain'],
  'payments:domain': ['auth:domain', 'database:domain'],
  'admin:domain': ['auth:domain'],
  'testing:domain': ['mocks:domain'],
};

// Parse action string from trigger rules (e.g., "LOAD(auth:domain)")
export function parseActionString(actionStr: string): TriggerAction | TriggerAction[] {
  const actions: TriggerAction[] = [];

  // Split by + for multiple actions
  const parts = actionStr.split('+').map((s) => s.trim());

  for (const part of parts) {
    // Match action pattern: ACTION(args)
    const match = part.match(/^(\w+)\((.*)\)$/);
    if (!match) {
      throw new Error(`Invalid action string: ${part}`);
    }

    const [, actionType, args] = match;

    switch (actionType) {
      case 'LOAD': {
        const contextId = args.trim();
        const priority = getPriorityForContext(contextId);
        const contextType = getContextType(contextId);
        actions.push(createLoadAction(contextId, priority, contextType));

        // Check for cascade rules
        if (CASCADE_RULES[contextId]) {
          for (const cascadeId of CASCADE_RULES[contextId]) {
            const cascadePriority = getPriorityForContext(cascadeId);
            const cascadeType = getContextType(cascadeId);
            actions.push(createLoadAction(cascadeId, cascadePriority, cascadeType));
          }
        }
        break;
      }

      case 'UNLOAD': {
        const contextId = args.trim();
        const priority = getUnloadPriorityForContext(contextId);
        actions.push(createUnloadAction(contextId, priority));
        break;
      }

      case 'UNLOAD_LRU': {
        // Parse EXCEPT clause if present
        const exceptMatch = args.match(/EXCEPT\[(.*)\]/);
        const except = exceptMatch ? exceptMatch[1].split(',').map((s) => s.trim()) : undefined;
        actions.push(createUnloadLRUAction(except));
        break;
      }

      case 'UNLOAD_ALL': {
        // Parse EXCEPT clause if present
        const exceptMatch = args.match(/EXCEPT\[(.*)\]/);
        const except = exceptMatch ? exceptMatch[1].split(',').map((s) => s.trim()) : undefined;
        actions.push(createUnloadAllAction(except));
        break;
      }

      default:
        throw new Error(`Unknown action type: ${actionType}`);
    }
  }

  return actions.length === 1 ? actions[0] : actions;
}

// Helper function to determine priority based on context ID
function getPriorityForContext(contextId: string): number {
  if (contextId === 'root') {
    return PRIORITY_LEVELS.ROOT;
  }
  if (contextId.includes('security')) {
    return PRIORITY_LEVELS.SECURITY;
  }
  if (contextId.endsWith(':domain')) {
    return PRIORITY_LEVELS.TRIGGERED_DOMAIN;
  }
  if (contextId.startsWith('ADR-')) {
    return PRIORITY_LEVELS.ADR;
  }
  if (contextId.endsWith(':feature')) {
    return PRIORITY_LEVELS.FEATURE;
  }
  return PRIORITY_LEVELS.DEFAULT;
}

// Helper function to determine unload priority based on context ID
function getUnloadPriorityForContext(contextId: string): number {
  if (contextId === 'root') {
    return UNLOAD_PRIORITY_LEVELS.ROOT;
  }
  if (contextId.includes('security')) {
    return UNLOAD_PRIORITY_LEVELS.SECURITY;
  }
  if (contextId.endsWith(':domain')) {
    return UNLOAD_PRIORITY_LEVELS.UNUSED_DOMAIN;
  }
  if (contextId.startsWith('ADR-')) {
    return UNLOAD_PRIORITY_LEVELS.ADR;
  }
  if (contextId.endsWith(':feature')) {
    return UNLOAD_PRIORITY_LEVELS.FEATURE;
  }
  return UNLOAD_PRIORITY_LEVELS.UNUSED_DOMAIN;
}

// Helper function to determine context type from ID
function getContextType(contextId: string): 'domain' | 'adr' | 'feature' | undefined {
  if (contextId.endsWith(':domain')) {
    return 'domain';
  }
  if (contextId.startsWith('ADR-')) {
    return 'adr';
  }
  if (contextId.endsWith(':feature')) {
    return 'feature';
  }
  return undefined;
}

// Action executor interface
export interface ActionExecutor {
  executeLoad(contextId: string, contextType?: string): Promise<void>;
  executeUnload(contextId: string): Promise<void>;
  executeUnloadLRU(except?: string[], count?: number): Promise<void>;
  executeUnloadAll(except?: string[]): Promise<void>;
}

// Execute an action using the provided executor
export async function executeAction(
  action: TriggerAction,
  executor: ActionExecutor
): Promise<void> {
  switch (action.type) {
    case ActionType.LOAD:
      await executor.executeLoad(action.contextId, action.contextType);
      break;

    case ActionType.UNLOAD:
      await executor.executeUnload(action.contextId);
      break;

    case ActionType.CASCADE_LOAD:
      for (const contextId of action.contextIds) {
        await executor.executeLoad(contextId);
      }
      break;

    case ActionType.UNLOAD_LRU:
      await executor.executeUnloadLRU(action.except, action.count);
      break;

    case ActionType.UNLOAD_ALL:
      await executor.executeUnloadAll(action.except);
      break;

    default:
      throw new Error(`Unknown action type: ${(action as TriggerAction).type}`);
  }
}

// Sort actions by priority (higher priority first)
export function sortActionsByPriority(actions: TriggerAction[]): TriggerAction[] {
  return [...actions].sort((a, b) => b.priority - a.priority);
}
