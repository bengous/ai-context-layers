// Deduplication engine for compiled prompts
// Implements DEDUPLICATION rules from compilation.rules

export interface DedupOptions {
  mergeThreshold?: number; // Similarity threshold for merging (0-1)
  referenceStyle?: 'see_above' | 'as_above' | 'ref';
}

export class Deduplicator {
  private seenConstraints: Map<string, number> = new Map();
  private mergedGroups: Map<string, string[]> = new Map();

  constructor(private options: DedupOptions = {}) {
    this.options.mergeThreshold = options.mergeThreshold ?? 0.8;
    this.options.referenceStyle = options.referenceStyle ?? 'see_above';
  }

  deduplicate(prompt: string): string {
    this.reset();

    const lines = prompt.split('\n');
    const result: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const processedLine = this.processLine(line, i);

      if (processedLine !== null) {
        result.push(processedLine);
      }
    }

    return this.applyMergedGroups(result.join('\n'));
  }

  private reset(): void {
    this.seenConstraints.clear();
    this.mergedGroups.clear();
  }

  private processLine(line: string, lineNumber: number): string | null {
    // Skip empty lines and headers
    if (!line.trim() || line.startsWith('#')) {
      return line;
    }

    // Extract constraint content
    const constraint = this.extractConstraint(line);
    if (!constraint) {
      return line;
    }

    // Check for exact duplicates
    if (this.seenConstraints.has(constraint)) {
      const firstOccurrence = this.seenConstraints.get(constraint);
      if (typeof firstOccurrence === 'number') {
        return this.createReference(line, firstOccurrence);
      }
    }

    // Check for similar constraints that can be merged
    const similar = this.findSimilarConstraint(constraint);
    if (similar) {
      this.addToMergeGroup(similar, constraint);
      return null; // Will be merged later
    }

    // First occurrence - record it
    this.seenConstraints.set(constraint, lineNumber);
    return line;
  }

  private extractConstraint(line: string): string | null {
    // Remove common prefixes and markers
    const patterns = [
      /^(CRITICAL:|IMPORTANT:|NEVER|ALWAYS|THRESHOLD:)\s*/i,
      /^(\*\*CRITICAL:\*\*|\*\*IMPORTANT:\*\*)\s*/,
      /^[-•]\s*/,
      /^\d+\.\s*/,
    ];

    let cleaned = line.trim();
    for (const pattern of patterns) {
      cleaned = cleaned.replace(pattern, '');
    }

    // Normalize whitespace
    cleaned = cleaned.replace(/\s+/g, ' ').trim();

    // Return null if too short or likely not a constraint
    if (cleaned.length < 10 || cleaned.startsWith('##')) {
      return null;
    }

    return cleaned;
  }

  private createReference(originalLine: string, firstOccurrence: number): string {
    const prefix = this.extractPrefix(originalLine);
    const refStyle = this.options.referenceStyle;

    switch (refStyle) {
      case 'see_above':
        return `${prefix}(see line ${firstOccurrence + 1} above)`;
      case 'as_above':
        return `${prefix}(as above, line ${firstOccurrence + 1})`;
      case 'ref':
        return `${prefix}[ref: L${firstOccurrence + 1}]`;
      default:
        return `${prefix}(see above)`;
    }
  }

  private extractPrefix(line: string): string {
    const match = line.match(/^(\s*(?:[-•]\s*|\d+\.\s*|(?:CRITICAL:|IMPORTANT:)\s*)?)/);
    return match ? match[1] : '';
  }

  private findSimilarConstraint(constraint: string): string | null {
    const threshold = this.options.mergeThreshold ?? 0.8;

    for (const [seen, _] of this.seenConstraints) {
      const similarity = this.calculateSimilarity(constraint, seen);
      if (similarity >= threshold && similarity < 1.0) {
        return seen;
      }
    }

    return null;
  }

  private calculateSimilarity(a: string, b: string): number {
    // Simple token-based similarity
    const tokensA = new Set(a.toLowerCase().split(/\s+/));
    const tokensB = new Set(b.toLowerCase().split(/\s+/));

    const intersection = new Set([...tokensA].filter((x) => tokensB.has(x)));
    const union = new Set([...tokensA, ...tokensB]);

    if (union.size === 0) {
      return 0;
    }
    return intersection.size / union.size;
  }

  private addToMergeGroup(key: string, value: string): void {
    if (!this.mergedGroups.has(key)) {
      this.mergedGroups.set(key, [key]);
    }
    this.mergedGroups.get(key)?.push(value);
  }

  private applyMergedGroups(prompt: string): string {
    if (this.mergedGroups.size === 0) {
      return prompt;
    }

    let result = prompt;

    // Replace merged groups with combined statements
    for (const [key, group] of this.mergedGroups) {
      if (group.length <= 1) {
        continue;
      }

      // Create merged statement
      const merged = this.createMergedStatement(group);

      // Replace first occurrence with merged statement
      const keyPattern = this.escapeRegex(key);
      result = result.replace(new RegExp(keyPattern, 'i'), merged);
    }

    return result;
  }

  private createMergedStatement(constraints: string[]): string {
    // Find common tokens
    const tokenSets = constraints.map((c) => new Set(c.split(/\s+/)));
    let common: Set<string> = tokenSets.length > 0 ? new Set(tokenSets[0]) : new Set();
    for (let i = 1; i < tokenSets.length; i++) {
      const next = new Set<string>();
      for (const x of common) {
        if (tokenSets[i].has(x)) {
          next.add(x);
        }
      }
      common = next;
    }

    // Find unique tokens for each constraint
    const unique = constraints.map((c) => {
      const tokens = c.split(/\s+/);
      return tokens.filter((t) => !common.has(t)).join(' ');
    });

    // Build merged statement
    const commonStr = [...common].join(' ');
    const uniqueStr = unique.filter((u) => u).join(', ');

    if (uniqueStr) {
      return `${commonStr} (${uniqueStr})`;
    }
    return commonStr;
  }

  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Calculate token reduction metrics
  calculateTokenReduction(original: string, deduplicated: string): number {
    const originalTokens = this.countTokens(original);
    const deduplicatedTokens = this.countTokens(deduplicated);

    if (originalTokens === 0) {
      return 0;
    }
    return ((originalTokens - deduplicatedTokens) / originalTokens) * 100;
  }

  private countTokens(text: string): number {
    // Simple approximation: ~4 characters per token
    return Math.ceil(text.length / 4);
  }
}

// Helper function for semantic grouping
export function groupSimilarConstraints(
  constraints: string[],
  threshold = 0.7
): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  const processed = new Set<string>();

  for (const constraint of constraints) {
    if (processed.has(constraint)) {
      continue;
    }

    const group: string[] = [constraint];
    processed.add(constraint);

    for (const other of constraints) {
      if (processed.has(other)) {
        continue;
      }

      const similarity = calculateSimilarity(constraint, other);
      if (similarity >= threshold) {
        group.push(other);
        processed.add(other);
      }
    }

    if (group.length > 1) {
      groups.set(constraint, group);
    }
  }

  return groups;
}

function calculateSimilarity(a: string, b: string): number {
  const tokensA = new Set(a.toLowerCase().split(/\s+/));
  const tokensB = new Set(b.toLowerCase().split(/\s+/));

  const intersection = new Set([...tokensA].filter((x) => tokensB.has(x)));
  const union = new Set([...tokensA, ...tokensB]);

  if (union.size === 0) {
    return 0;
  }
  return intersection.size / union.size;
}
