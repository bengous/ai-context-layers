// Pattern matching logic for trigger engine

import { minimatch } from 'minimatch';
import type {
  CodePatternEvent,
  ContextSwitchEvent,
  ErrorTypeEvent,
  EventType,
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

export interface MatchPattern {
  type: EventType;
  pattern: string | RegExp | ((event: TriggerEvent) => boolean);
  conditions?: Record<string, unknown>;
}

export interface MatchResult {
  matched: boolean;
  pattern?: MatchPattern;
  event: TriggerEvent;
  metadata?: Record<string, unknown>;
}

// Pattern matcher class
export class PatternMatcher {
  private patterns: Map<string, MatchPattern[]> = new Map();
  private compiledRegexCache: Map<string, RegExp> = new Map();

  // Register a pattern for matching
  registerPattern(id: string, pattern: MatchPattern): void {
    const existing = this.patterns.get(id) || [];
    existing.push(pattern);
    this.patterns.set(id, existing);
  }

  // Match an event against all registered patterns
  match(event: TriggerEvent): MatchResult[] {
    const results: MatchResult[] = [];

    for (const [, patterns] of this.patterns) {
      for (const pattern of patterns) {
        if (pattern.type !== event.type) {
          continue;
        }

        const matched = this.matchPattern(event, pattern);
        if (matched) {
          results.push({
            matched: true,
            pattern,
            event,
            metadata: this.extractMetadata(event, pattern),
          });
        }
      }
    }

    return results;
  }

  // Match a single pattern against an event
  private matchPattern(event: TriggerEvent, pattern: MatchPattern): boolean {
    // Custom function matcher
    if (typeof pattern.pattern === 'function') {
      return pattern.pattern(event);
    }

    switch (event.type) {
      case 'PATH_ACCESS':
        return this.matchPathAccess(event as PathAccessEvent, pattern);

      case 'IMPORT_DETECTED':
        return this.matchImportDetected(event as ImportDetectedEvent, pattern);

      case 'FUNCTION_CALL':
        return this.matchFunctionCall(event as FunctionCallEvent, pattern);

      case 'CODE_PATTERN':
        return this.matchCodePattern(event as CodePatternEvent, pattern);

      case 'KEYWORD_COUNT':
        return this.matchKeywordCount(event as KeywordCountEvent, pattern);

      case 'ERROR_TYPE':
        return this.matchErrorType(event as ErrorTypeEvent, pattern);

      case 'TASK_INTENT':
        return this.matchTaskIntent(event as TaskIntentEvent, pattern);

      case 'IDLE_TURNS':
        return this.matchIdleTurns(event as IdleTurnsEvent, pattern);

      case 'TOKEN_PRESSURE':
        return this.matchTokenPressure(event as TokenPressureEvent, pattern);

      case 'CONTEXT_SWITCH':
        return this.matchContextSwitch(event as ContextSwitchEvent, pattern);

      case 'PATH_EXIT':
        return this.matchPathExit(event as PathExitEvent, pattern);

      default:
        return false;
    }
  }

  // Path matching using glob patterns
  private matchPathAccess(event: PathAccessEvent, pattern: MatchPattern): boolean {
    if (typeof pattern.pattern !== 'string') {
      return false;
    }

    // Use minimatch for glob pattern matching
    // Support both exact patterns and wildcard patterns
    const globPattern = pattern.pattern;

    // For patterns like "*/auth/**", we need to handle the leading wildcard properly
    if (globPattern.startsWith('*/')) {
      // Match any prefix followed by the pattern
      const adjustedPattern = `**/${globPattern.substring(2)}`;
      return minimatch(event.filePath, adjustedPattern, {
        matchBase: false,
        dot: true,
      });
    }

    return minimatch(event.filePath, globPattern, {
      matchBase: true,
      dot: true,
    });
  }

  // Import matching (supports wildcards)
  private matchImportDetected(event: ImportDetectedEvent, pattern: MatchPattern): boolean {
    if (typeof pattern.pattern !== 'string') {
      return false;
    }

    const patternStr = pattern.pattern;

    // Check if pattern has wildcard
    if (patternStr.includes('*')) {
      // Convert to glob pattern and use minimatch
      return minimatch(event.packageName, patternStr, {
        matchBase: true,
        dot: true,
      });
    }

    // Exact match
    return event.packageName === patternStr;
  }

  // Function call matching
  private matchFunctionCall(event: FunctionCallEvent, pattern: MatchPattern): boolean {
    if (typeof pattern.pattern !== 'string') {
      return false;
    }

    // Support dot notation (e.g., "db.select")
    return event.functionName === pattern.pattern;
  }

  // Code pattern matching (regex)
  private matchCodePattern(event: CodePatternEvent, pattern: MatchPattern): boolean {
    if (pattern.pattern instanceof RegExp) {
      return pattern.pattern.test(event.match);
    }

    if (typeof pattern.pattern === 'string') {
      // Compile and cache regex
      let regex = this.compiledRegexCache.get(pattern.pattern);
      if (!regex) {
        try {
          regex = new RegExp(pattern.pattern);
          this.compiledRegexCache.set(pattern.pattern, regex);
        } catch {
          return false;
        }
      }
      return regex.test(event.match);
    }

    return false;
  }

  // Keyword count matching (with threshold)
  private matchKeywordCount(event: KeywordCountEvent, pattern: MatchPattern): boolean {
    if (typeof pattern.pattern !== 'string') {
      return false;
    }

    // Check if keyword matches
    if (event.keyword !== pattern.pattern) {
      return false;
    }

    // Check count condition if specified
    if (pattern.conditions?.count !== undefined) {
      const threshold = pattern.conditions.count as number;
      return event.count >= threshold;
    }

    // Default: match if keyword appears at least once
    return event.count > 0;
  }

  // Error type matching
  private matchErrorType(event: ErrorTypeEvent, pattern: MatchPattern): boolean {
    if (typeof pattern.pattern !== 'string') {
      return false;
    }

    // Case-insensitive match
    return event.errorType.toLowerCase().includes(pattern.pattern.toLowerCase());
  }

  // Task intent matching
  private matchTaskIntent(event: TaskIntentEvent, pattern: MatchPattern): boolean {
    if (typeof pattern.pattern !== 'string') {
      return false;
    }

    return event.intent === pattern.pattern;
  }

  // Idle turns matching
  private matchIdleTurns(event: IdleTurnsEvent, pattern: MatchPattern): boolean {
    if (pattern.conditions?.threshold !== undefined) {
      const threshold = pattern.conditions.threshold as number;
      return event.turns > threshold;
    }

    // Default threshold from spec
    return event.turns > 10;
  }

  // Token pressure matching
  private matchTokenPressure(event: TokenPressureEvent, pattern: MatchPattern): boolean {
    if (pattern.conditions?.threshold !== undefined) {
      const threshold = pattern.conditions.threshold as number;
      return event.usageRatio > threshold;
    }

    // Default thresholds from spec
    if (typeof pattern.pattern === 'string') {
      const threshold = Number.parseFloat(pattern.pattern);
      return event.usageRatio > threshold;
    }

    return false;
  }

  // Context switch matching
  private matchContextSwitch(event: ContextSwitchEvent, pattern: MatchPattern): boolean {
    if (pattern.conditions?.from !== undefined && pattern.conditions?.to !== undefined) {
      return event.from === pattern.conditions.from && event.to === pattern.conditions.to;
    }

    // Any context switch
    return event.from !== event.to;
  }

  // Path exit matching
  private matchPathExit(event: PathExitEvent, _pattern: MatchPattern): boolean {
    // Check if current path no longer matches any trigger paths
    for (const triggerPath of event.triggerPaths) {
      if (
        minimatch(event.currentPath, triggerPath, {
          matchBase: true,
          dot: true,
        })
      ) {
        return false; // Still in a trigger path
      }
    }

    return true; // Exited all trigger paths
  }

  // Extract metadata from match
  private extractMetadata(event: TriggerEvent, _pattern: MatchPattern): Record<string, unknown> {
    const metadata: Record<string, unknown> = {
      eventType: event.type,
      timestamp: event.timestamp,
      patternType: typeof _pattern.pattern,
    };

    // Add event-specific metadata
    switch (event.type) {
      case 'PATH_ACCESS':
        metadata.filePath = (event as PathAccessEvent).filePath;
        break;
      case 'IMPORT_DETECTED':
        metadata.packageName = (event as ImportDetectedEvent).packageName;
        break;
      case 'FUNCTION_CALL':
        metadata.functionName = (event as FunctionCallEvent).functionName;
        break;
      case 'KEYWORD_COUNT':
        metadata.keyword = (event as KeywordCountEvent).keyword;
        metadata.count = (event as KeywordCountEvent).count;
        break;
      case 'TOKEN_PRESSURE':
        metadata.usageRatio = (event as TokenPressureEvent).usageRatio;
        break;
    }

    return metadata;
  }

  // Clear all patterns
  clear(): void {
    this.patterns.clear();
    this.compiledRegexCache.clear();
  }

  // Get all registered patterns
  getPatterns(): Map<string, MatchPattern[]> {
    return new Map(this.patterns);
  }
}

// Helper function to create patterns from trigger rules
export function createPatternFromRule(
  eventType: EventType,
  pattern: string,
  conditions?: Record<string, unknown>
): MatchPattern {
  return {
    type: eventType,
    pattern,
    conditions,
  };
}

// Parse MATCH expression from trigger rules
export function parseMatchExpression(expr: string): MatchPattern | null {
  // Parse expressions like: MATCH(file_path, "*/auth/**")
  // or: MATCH(word, "authentication", count >= 3)
  const match = expr.match(/MATCH\(([^,]+),\s*"([^"]+)"(?:,\s*(.+))?\)/);

  if (!match) {
    return null;
  }

  const [, field, pattern, condition] = match;

  // Determine event type based on field
  let eventType: EventType;
  const conditions: Record<string, unknown> = {};

  switch (field.trim()) {
    case 'file_path':
      eventType = 'PATH_ACCESS' as EventType;
      break;
    case 'package_name':
      eventType = 'IMPORT_DETECTED' as EventType;
      break;
    case 'name':
      eventType = 'FUNCTION_CALL' as EventType;
      break;
    case 'regex':
      eventType = 'CODE_PATTERN' as EventType;
      break;
    case 'word':
      eventType = 'KEYWORD_COUNT' as EventType;
      // Parse count condition if present
      if (condition) {
        const countMatch = condition.match(/count\s*>=\s*(\d+)/);
        if (countMatch) {
          conditions.count = Number.parseInt(countMatch[1], 10);
        }
      }
      break;
    case 'error':
      eventType = 'ERROR_TYPE' as EventType;
      break;
    case 'intent':
      eventType = 'TASK_INTENT' as EventType;
      break;
    default:
      return null;
  }

  return createPatternFromRule(eventType, pattern, conditions);
}
