// Attention positioning algorithms for compiled prompts
// Implements EDGE_EMPHASIS and REPETITION rules from compilation.rules

export type Priority = 'critical' | 'important' | 'normal' | 'reminder';

export interface AttentionRule {
  pattern: RegExp;
  priority: Priority;
  positions?: ('start' | 'middle' | 'end')[];
}

export interface AttentionOptions {
  criticalRepetitions?: number; // How many times to repeat critical items
  edgeWindowSize?: number; // Size of edge regions (in lines)
  preserveStructure?: boolean; // Try to maintain section structure
}

export class AttentionPositioner {
  private rules: AttentionRule[] = [
    {
      pattern: /^(CRITICAL:|NEVER\s+|\*\*CRITICAL:\*\*)/i,
      priority: 'critical',
      positions: ['start', 'middle', 'end'],
    },
    {
      pattern: /^(IMPORTANT:|ALWAYS\s+|\*\*IMPORTANT:\*\*)/i,
      priority: 'important',
      positions: ['start'],
    },
    {
      pattern: /^(THRESHOLD:|ABORT:|MUST\s+)/i,
      priority: 'important',
      positions: ['start'],
    },
    {
      pattern: /^(REMINDER:|NOTE:|Remember:)/i,
      priority: 'reminder',
      positions: ['end'],
    },
  ];

  constructor(private options: AttentionOptions = {}) {
    this.options.criticalRepetitions = options.criticalRepetitions ?? 3;
    this.options.edgeWindowSize = options.edgeWindowSize ?? 5;
    this.options.preserveStructure = options.preserveStructure ?? true;
  }

  positionForAttention(prompt: string): string {
    const sections = this.parseIntoSections(prompt);
    const categorized = this.categorizeContent(sections);
    const repositioned = this.repositionContent(categorized);

    return this.reconstructPrompt(repositioned);
  }

  private parseIntoSections(prompt: string): Map<string, string[]> {
    const sections = new Map<string, string[]>();
    const lines = prompt.split('\n');

    let currentSection = 'main';
    let currentContent: string[] = [];

    for (const line of lines) {
      // Detect section headers
      if (line.startsWith('##')) {
        if (currentContent.length > 0) {
          sections.set(currentSection, currentContent);
        }

        // Determine section type from header
        if (line.match(/CRITICAL|REQUIREMENT/i)) {
          currentSection = 'critical';
        } else if (line.match(/REMINDER|IMPORTANT/i)) {
          currentSection = 'reminders';
        } else if (line.match(/MAIN|CONTENT|PROCEDURE/i)) {
          currentSection = 'main';
        } else {
          currentSection = line.replace(/^#+\s*/, '').toLowerCase();
        }

        currentContent = [line];
      } else {
        currentContent.push(line);
      }
    }

    // Save last section
    if (currentContent.length > 0) {
      sections.set(currentSection, currentContent);
    }

    return sections;
  }

  private categorizeContent(sections: Map<string, string[]>): Map<Priority, string[]> {
    const categorized = new Map<Priority, string[]>();

    // Initialize categories
    for (const priority of ['critical', 'important', 'normal', 'reminder'] as Priority[]) {
      categorized.set(priority, []);
    }

    // Process all sections
    for (const [_, lines] of sections) {
      for (const line of lines) {
        const priority = this.determinePriority(line);
        categorized.get(priority)?.push(line);
      }
    }

    return categorized;
  }

  private determinePriority(line: string): Priority {
    // Skip empty lines and preserve them as normal
    if (!line.trim()) {
      return 'normal';
    }

    // Check against rules
    for (const rule of this.rules) {
      if (rule.pattern.test(line)) {
        return rule.priority;
      }
    }

    // Default to normal
    return 'normal';
  }

  private repositionContent(categorized: Map<Priority, string[]>): {
    start: string[];
    middle: string[];
    end: string[];
  } {
    const result = {
      start: [] as string[],
      middle: [] as string[],
      end: [] as string[],
    };

    // Process critical items (only repeat if option is > 1)
    const critical = categorized.get('critical') ?? [];
    if (critical.length > 0) {
      // Remove duplicates but preserve order
      const uniqueCritical = this.removeDuplicates(critical);

      // Add to start (always)
      if (!uniqueCritical.some((line) => line.includes('CRITICAL REQUIREMENTS'))) {
        result.start.push('## CRITICAL REQUIREMENTS');
      }
      result.start.push(...uniqueCritical.filter((line) => !line.startsWith('##')));
      result.start.push('');

      // Only add repetitions if explicitly requested and > 1
      if ((this.options.criticalRepetitions ?? 0) > 2) {
        // Add abbreviated reminder at end only
        result.end.push('');
        result.end.push(
          'CRITICAL: ' +
            uniqueCritical
              .filter((line) => !line.startsWith('##') && line.trim())
              .map((line) => line.replace(/^(CRITICAL:|NEVER\s+)/i, '').trim())
              .filter((_v, i) => i < 2) // Only first 2 critical items
              .join('; ')
        );
      }
    }

    // Process important items (appear at start)
    const important = categorized.get('important') ?? [];
    if (important.length > 0) {
      const uniqueImportant = this.removeDuplicates(important);

      // Only add if there are items
      if (uniqueImportant.filter((line) => !line.startsWith('##') && line.trim()).length > 0) {
        result.start.push(...uniqueImportant.filter((line) => !line.startsWith('##')));
        result.start.push('');
      }
    }

    // Process normal content (goes in middle)
    const normal = categorized.get('normal') ?? [];
    if (normal.length > 0) {
      // Keep all normal content as-is
      result.middle.push(...normal);
    }

    // Process reminders (appear at end - only if they exist)
    const reminders = categorized.get('reminder') ?? [];
    if (reminders.length > 0) {
      const uniqueReminders = this.removeDuplicates(reminders);
      if (uniqueReminders.filter((line) => line.trim()).length > 0) {
        result.end.push('');
        result.end.push(...uniqueReminders);
      }
    }

    return result;
  }

  private removeDuplicates(lines: string[]): string[] {
    const seen = new Set<string>();
    const result: string[] = [];

    for (const line of lines) {
      // Normalize for comparison
      const normalized = line.trim().toLowerCase();

      // Keep empty lines and headers
      if (!line.trim() || line.startsWith('#')) {
        result.push(line);
        continue;
      }

      // Skip if we've seen this content
      if (seen.has(normalized)) {
        continue;
      }

      seen.add(normalized);
      result.push(line);
    }

    return result;
  }

  private reconstructPrompt(repositioned: {
    start: string[];
    middle: string[];
    end: string[];
  }): string {
    const parts: string[] = [];

    // Add start section (critical and important)
    if (repositioned.start.length > 0) {
      parts.push(...repositioned.start);
    }

    // Add middle section (normal content)
    if (repositioned.middle.length > 0) {
      parts.push(...repositioned.middle);
    }

    // Add end section (reminders if any)
    if (repositioned.end.length > 0) {
      // Only add if there's actual content
      const hasContent = repositioned.end.some((line) => line.trim() && !line.startsWith('##'));
      if (hasContent) {
        if (parts.length > 0 && parts[parts.length - 1].trim()) {
          parts.push('');
        }
        parts.push(...repositioned.end);
      }
    }

    // Clean up multiple empty lines
    const cleaned: string[] = [];
    let previousEmpty = false;

    for (const line of parts) {
      if (line.trim()) {
        cleaned.push(line);
        previousEmpty = false;
      } else if (!previousEmpty) {
        cleaned.push(line);
        previousEmpty = true;
      }
    }

    return cleaned.join('\n').trim();
  }

  // Apply edge emphasis positioning
  applyEdgeEmphasis(lines: string[]): string[] {
    const edgeSize = this.options.edgeWindowSize ?? 5;
    const result: string[] = [];

    // Collect critical items
    const criticalItems: string[] = [];
    const importantItems: string[] = [];
    const reminderItems: string[] = [];
    const normalItems: string[] = [];

    for (const line of lines) {
      const priority = this.determinePriority(line);
      switch (priority) {
        case 'critical':
          criticalItems.push(line);
          break;
        case 'important':
          importantItems.push(line);
          break;
        case 'reminder':
          reminderItems.push(line);
          break;
        default:
          normalItems.push(line);
      }
    }

    // Build result with edge emphasis
    // Start edge: critical and important
    result.push(...criticalItems.slice(0, edgeSize));
    result.push(...importantItems.slice(0, edgeSize));

    // Middle: remaining important and normal content
    result.push(...importantItems.slice(edgeSize));
    result.push(...normalItems);

    // End edge: reminders and repeated critical
    result.push(...reminderItems);
    if (criticalItems.length > 0) {
      result.push('', '// Critical constraints (repeated for emphasis):');
      result.push(...criticalItems.slice(0, Math.min(edgeSize, criticalItems.length)));
    }

    return result;
  }
}
