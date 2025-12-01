// Main optimizer for Dynamic Context Language compiled prompts
// Orchestrates deduplication and attention positioning

import { type AttentionOptions, AttentionPositioner } from './attention';
import { Deduplicator, type DedupOptions } from './dedup';

export interface OptimizerOptions {
  targetReduction?: number; // Target token reduction percentage (default: 30)
  dedup?: DedupOptions;
  attention?: AttentionOptions;
  verbose?: boolean; // Log optimization metrics
  preserveSemantics?: boolean; // Ensure semantic meaning is preserved
  mode?: 'aggressive' | 'balanced' | 'conservative';
}

export interface OptimizationMetrics {
  originalTokens: number;
  optimizedTokens: number;
  tokenReduction: number; // Percentage reduction
  duplicatesRemoved: number; // Count of duplicates removed
  processingTimeMs: number; // Processing time in milliseconds
  reductionPercentage?: number; // Alias for tokenReduction
  dedupReduction?: number;
  structureReduction?: number;
  semanticScore?: number; // 0-1, how well semantics were preserved
}

export class Optimizer {
  private deduplicator: Deduplicator;
  private attentionPositioner: AttentionPositioner;
  private metrics: OptimizationMetrics | null = null;

  constructor(private options: OptimizerOptions = {}) {
    // Set defaults based on mode
    this.applyModeDefaults();

    // Initialize sub-optimizers
    this.deduplicator = new Deduplicator(options.dedup);
    this.attentionPositioner = new AttentionPositioner(options.attention);
  }

  private applyModeDefaults(): void {
    const mode = this.options.mode ?? 'balanced';

    switch (mode) {
      case 'aggressive':
        this.options.targetReduction = this.options.targetReduction ?? 40;
        this.options.dedup = {
          mergeThreshold: 0.6,
          referenceStyle: 'ref',
          ...this.options.dedup,
        };
        this.options.attention = {
          criticalRepetitions: 1, // No repetition in aggressive mode
          edgeWindowSize: 3,
          preserveStructure: false,
          ...this.options.attention,
        };
        this.options.preserveSemantics = false; // Skip semantic checks in aggressive mode
        break;

      case 'conservative':
        this.options.targetReduction = this.options.targetReduction ?? 20;
        this.options.dedup = {
          mergeThreshold: 0.9,
          referenceStyle: 'see_above',
          ...this.options.dedup,
        };
        this.options.attention = {
          criticalRepetitions: 3,
          edgeWindowSize: 7,
          preserveStructure: true,
          ...this.options.attention,
        };
        break;
      default:
        this.options.targetReduction = this.options.targetReduction ?? 30;
        this.options.dedup = {
          mergeThreshold: 0.8,
          referenceStyle: 'see_above',
          ...this.options.dedup,
        };
        this.options.attention = {
          criticalRepetitions: 3,
          edgeWindowSize: 5,
          preserveStructure: true,
          ...this.options.attention,
        };
    }

    this.options.preserveSemantics = this.options.preserveSemantics ?? true;
  }

  optimize(prompt: string, options?: OptimizerOptions): string {
    const startTime = Date.now();

    // Merge options if provided
    if (options) {
      this.options = { ...this.options, ...options };
      this.applyModeDefaults();

      // Recreate sub-optimizers with new options
      this.deduplicator = new Deduplicator(this.options.dedup);
      this.attentionPositioner = new AttentionPositioner(this.options.attention);
    }

    // Track original metrics
    const originalTokens = this.countTokens(prompt);
    const originalLines = prompt.split('\n');

    if (this.options.verbose) {
    }

    // Phase 1: Deduplication
    let optimized = this.deduplicator.deduplicate(prompt);
    const afterDedupTokens = this.countTokens(optimized);
    const dedupReduction = ((originalTokens - afterDedupTokens) / originalTokens) * 100;

    // Count duplicates removed (simple heuristic: count reduced lines)
    const optimizedLines = optimized.split('\n');
    const duplicatesRemoved = Math.max(0, originalLines.length - optimizedLines.length);

    if (this.options.verbose) {
    }

    // Phase 2: Additional compression first
    optimized = this.applyAdditionalCompression(optimized);
    const afterCompressionTokens = this.countTokens(optimized);

    // Phase 3: Attention positioning (should reorganize, not expand)
    // Skip attention positioning if it would increase size
    const testPositioned = this.attentionPositioner.positionForAttention(optimized);
    const positionedTokens = this.countTokens(testPositioned);

    // Only apply attention positioning if it doesn't increase size too much
    if (positionedTokens <= afterCompressionTokens * 1.1) {
      optimized = testPositioned;
    }

    // Phase 4: Ensure we meet reduction target
    let currentTokens = this.countTokens(optimized);
    let currentReduction = ((originalTokens - currentTokens) / originalTokens) * 100;

    // Apply aggressive compression if needed
    if (currentReduction < (this.options.targetReduction ?? 30)) {
      optimized = this.applyAggressiveCompression(optimized);
      currentTokens = this.countTokens(optimized);
      currentReduction = ((originalTokens - currentTokens) / originalTokens) * 100;

      // If still not meeting target and in aggressive mode, apply extreme compression
      if (
        currentReduction < (this.options.targetReduction ?? 30) &&
        this.options.mode === 'aggressive'
      ) {
        optimized = this.applyExtremeCompression(optimized);
      }
    }

    // Phase 5: Semantic preservation check
    if (this.options.preserveSemantics) {
      const semanticScore = this.validateSemantics(prompt, optimized);
      if (semanticScore < 0.8) {
        // Rollback some optimizations if semantics are too damaged
        optimized = this.restoreSemantics(prompt, optimized);
      }
    }

    // Calculate final metrics
    const finalTokens = this.countTokens(optimized);
    const structureReduction = ((afterCompressionTokens - finalTokens) / originalTokens) * 100;
    const tokenReduction = ((originalTokens - finalTokens) / originalTokens) * 100;
    const processingTimeMs = Date.now() - startTime;

    this.metrics = {
      originalTokens,
      optimizedTokens: finalTokens,
      tokenReduction,
      duplicatesRemoved,
      processingTimeMs,
      reductionPercentage: tokenReduction, // Alias
      dedupReduction,
      structureReduction: Math.max(0, structureReduction),
      semanticScore: this.validateSemantics(prompt, optimized),
    };

    if (this.options.verbose && this.metrics) {
    }

    return optimized;
  }

  private applyAdditionalCompression(prompt: string): string {
    const lines = prompt.split('\n');
    const compressed: string[] = [];

    for (const line of lines) {
      // Skip multiple empty lines
      if (!line.trim() && compressed.length > 0 && !compressed[compressed.length - 1].trim()) {
        continue;
      }

      // Compress verbose patterns
      let compressedLine = line;

      // Replace verbose phrases with shorter equivalents
      const compressionRules = [
        { from: /\bmust not\b/gi, to: "mustn't" },
        { from: /\bdo not\b/gi, to: "don't" },
        { from: /\bcannot\b/gi, to: "can't" },
        { from: /\bwill not\b/gi, to: "won't" },
        { from: /\bshould not\b/gi, to: "shouldn't" },
        { from: /\bit is\b/gi, to: "it's" },
        { from: /\bthat is\b/gi, to: "that's" },
        { from: /\byou are\b/gi, to: "you're" },
        { from: /\bwe are\b/gi, to: "we're" },
        { from: /\bthey are\b/gi, to: "they're" },
        { from: /\bPlease ensure that\b/gi, to: 'Ensure' },
        { from: /\bMake sure to\b/gi, to: 'Must' },
        { from: /\bIt is important to\b/gi, to: 'Important:' },
        { from: /\bIt is critical to\b/gi, to: 'CRITICAL:' },
        { from: /\bIn order to\b/gi, to: 'To' },
        { from: /\bdue to the fact that\b/gi, to: 'because' },
        { from: /\bin the event that\b/gi, to: 'if' },
        { from: /\bat this point in time\b/gi, to: 'now' },
        { from: /\bfor the purpose of\b/gi, to: 'to' },
      ];

      for (const rule of compressionRules) {
        compressedLine = compressedLine.replace(rule.from, rule.to);
      }

      // Remove redundant words
      compressedLine = compressedLine
        .replace(/\b(very|really|quite|just|simply)\s+/gi, '')
        .replace(/\s+/g, ' ')
        .trim();

      compressed.push(compressedLine);
    }

    return compressed.join('\n');
  }

  private applyAggressiveCompression(prompt: string): string {
    const lines = prompt.split('\n');
    const compressed: string[] = [];
    const seenContent = new Set<string>();

    for (const line of lines) {
      // Skip empty lines aggressively
      if (!line.trim()) {
        // Only keep if previous line was not empty
        if (compressed.length === 0 || compressed[compressed.length - 1].trim()) {
          compressed.push('');
        }
        continue;
      }

      // Skip duplicate content (normalized)
      const normalized = line
        .trim()
        .toLowerCase()
        .replace(/[^\w\s]/g, '');
      if (seenContent.has(normalized) && !line.startsWith('#')) {
        continue;
      }
      seenContent.add(normalized);

      // Apply aggressive compression rules
      let compressedLine = line;

      // Remove filler words and phrases
      const aggressiveRules = [
        { from: /\b(very|really|quite|just|simply|actually|basically)\s+/gi, to: '' },
        { from: /\b(please|kindly|ensure that|make sure that)\s+/gi, to: '' },
        { from: /\bit is (important|critical|essential) (to|that)\s+/gi, to: 'MUST ' },
        { from: /\byou (must|should|need to)\s+/gi, to: 'MUST ' },
        { from: /\bin order to\s+/gi, to: 'to ' },
        { from: /\bfor the purpose of\s+/gi, to: 'for ' },
        { from: /\bdue to the fact that\s+/gi, to: 'because ' },
        { from: /\bat this point in time\s+/gi, to: 'now ' },
        { from: /\bin the event that\s+/gi, to: 'if ' },
        { from: /\bwith respect to\s+/gi, to: 'about ' },
        { from: /\bin accordance with\s+/gi, to: 'per ' },
        { from: /\s+\([^)]*\)/g, to: '' }, // Remove parenthetical content
      ];

      for (const rule of aggressiveRules) {
        compressedLine = compressedLine.replace(rule.from, rule.to);
      }

      // Collapse multiple spaces
      compressedLine = compressedLine.replace(/\s+/g, ' ').trim();

      // Skip if line became too short after compression
      if (compressedLine.length > 2) {
        compressed.push(compressedLine);
      }
    }

    // Final pass: remove redundant sections
    const result: string[] = [];
    let inRedundantSection = false;

    for (const line of compressed) {
      // Skip redundant reminder sections if content already present
      if (line.includes('REMINDER') || line.includes('FINAL')) {
        inRedundantSection = true;
      } else if (line.startsWith('#')) {
        inRedundantSection = false;
      }

      if (!inRedundantSection || line.startsWith('#')) {
        result.push(line);
      }
    }

    return result.join('\n');
  }

  private applyExtremeCompression(prompt: string): string {
    // Last resort: extreme compression for aggressive mode
    const lines = prompt.split('\n');
    const essential: string[] = [];

    // Extract only the most essential information
    for (const line of lines) {
      const trimmed = line.trim();

      // Keep only critical constraints and key procedures
      if (trimmed.match(/^(CRITICAL:|NEVER\s+|MUST\s+)/i)) {
        // Shorten the constraint
        const shortened = trimmed
          .replace(/^(CRITICAL:|NEVER\s+|MUST\s+)/i, (match) => `${match.toUpperCase()}:`)
          .replace(/\s+/g, ' ')
          .substring(0, 50); // Truncate long lines
        essential.push(shortened);
      } else if (trimmed.match(/^\d+\./)) {
        // Keep numbered steps but compress
        const compressed = trimmed.replace(/^\d+\.\s*/, '• ').substring(0, 40);
        essential.push(compressed);
      } else if (trimmed.match(/^(THRESHOLD:|LOC|Files)/i)) {
        // Keep thresholds but compress
        essential.push(trimmed.replace(/must not exceed/gi, '<').substring(0, 30));
      }
    }

    // Remove duplicates
    const unique = [...new Set(essential)];

    // Group by type
    const critical = unique.filter((l) => l.match(/^(CRITICAL:|NEVER:)/i));
    const must = unique.filter((l) => l.match(/^MUST:/i));
    const steps = unique.filter((l) => l.startsWith('•'));
    const other = unique.filter(
      (l) => !critical.includes(l) && !must.includes(l) && !steps.includes(l)
    );

    // Reconstruct in priority order
    const result: string[] = [];
    if (critical.length > 0) {
      result.push(...critical.slice(0, 3)); // Max 3 critical
    }
    if (must.length > 0) {
      result.push(...must.slice(0, 2)); // Max 2 must
    }
    if (steps.length > 0) {
      result.push(`Steps: ${steps.slice(0, 3).join('; ')}`);
    }
    if (other.length > 0) {
      result.push(...other.slice(0, 2));
    }

    return result.join('\n');
  }

  private validateSemantics(original: string, optimized: string): number {
    // Extract key semantic elements from both versions
    const originalElements = this.extractSemanticElements(original);
    const optimizedElements = this.extractSemanticElements(optimized);

    // Calculate preservation score
    let score = 0;
    let totalWeight = 0;

    // Check critical constraints (weight: 0.4)
    const criticalPreserved = this.compareElements(
      originalElements.critical,
      optimizedElements.critical
    );
    score += criticalPreserved * 0.4;
    totalWeight += 0.4;

    // Check important constraints (weight: 0.3)
    const importantPreserved = this.compareElements(
      originalElements.important,
      optimizedElements.important
    );
    score += importantPreserved * 0.3;
    totalWeight += 0.3;

    // Check procedures (weight: 0.2)
    const proceduresPreserved = this.compareElements(
      originalElements.procedures,
      optimizedElements.procedures
    );
    score += proceduresPreserved * 0.2;
    totalWeight += 0.2;

    // Check thresholds (weight: 0.1)
    const thresholdsPreserved = this.compareElements(
      originalElements.thresholds,
      optimizedElements.thresholds
    );
    score += thresholdsPreserved * 0.1;
    totalWeight += 0.1;

    return totalWeight > 0 ? score / totalWeight : 1;
  }

  private extractSemanticElements(text: string): {
    critical: Set<string>;
    important: Set<string>;
    procedures: Set<string>;
    thresholds: Set<string>;
  } {
    const elements = {
      critical: new Set<string>(),
      important: new Set<string>(),
      procedures: new Set<string>(),
      thresholds: new Set<string>(),
    };

    const lines = text.split('\n');
    for (const line of lines) {
      const cleaned = line.trim();

      if (cleaned.match(/^(CRITICAL:|NEVER\s+|\*\*CRITICAL:\*\*)/i)) {
        elements.critical.add(this.normalizeElement(cleaned));
      } else if (cleaned.match(/^(IMPORTANT:|ALWAYS\s+|\*\*IMPORTANT:\*\*)/i)) {
        elements.important.add(this.normalizeElement(cleaned));
      } else if (cleaned.match(/^(Procedure:|Steps:|\d+\.)/i)) {
        elements.procedures.add(this.normalizeElement(cleaned));
      } else if (cleaned.match(/^(THRESHOLD:|ABORT:)/i)) {
        elements.thresholds.add(this.normalizeElement(cleaned));
      }
    }

    return elements;
  }

  private normalizeElement(element: string): string {
    return element
      .toLowerCase()
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private compareElements(original: Set<string>, optimized: Set<string>): number {
    if (original.size === 0) {
      return 1;
    }

    let preserved = 0;
    for (const element of original) {
      // Check exact match or fuzzy match
      if (optimized.has(element)) {
        preserved++;
      } else {
        // Check for fuzzy match (80% similarity)
        for (const opt of optimized) {
          if (this.calculateSimilarity(element, opt) >= 0.8) {
            preserved += 0.8;
            break;
          }
        }
      }
    }

    return preserved / original.size;
  }

  private calculateSimilarity(a: string, b: string): number {
    const tokensA = new Set(a.split(/\s+/));
    const tokensB = new Set(b.split(/\s+/));

    const intersection = new Set([...tokensA].filter((x) => tokensB.has(x)));
    const union = new Set([...tokensA, ...tokensB]);

    if (union.size === 0) {
      return 0;
    }
    return intersection.size / union.size;
  }

  private restoreSemantics(original: string, optimized: string): string {
    // Extract critical elements that might have been lost
    const originalElements = this.extractSemanticElements(original);
    const optimizedElements = this.extractSemanticElements(optimized);

    const missingCritical: string[] = [];
    const missingImportant: string[] = [];

    // Find missing critical elements
    for (const element of originalElements.critical) {
      let found = false;
      for (const opt of optimizedElements.critical) {
        if (this.calculateSimilarity(element, opt) >= 0.8) {
          found = true;
          break;
        }
      }
      if (!found) {
        // Find the original line
        const originalLines = original.split('\n');
        for (const line of originalLines) {
          if (this.normalizeElement(line) === element) {
            missingCritical.push(line);
            break;
          }
        }
      }
    }

    // Find missing important elements
    for (const element of originalElements.important) {
      let found = false;
      for (const opt of optimizedElements.important) {
        if (this.calculateSimilarity(element, opt) >= 0.8) {
          found = true;
          break;
        }
      }
      if (!found) {
        const originalLines = original.split('\n');
        for (const line of originalLines) {
          if (this.normalizeElement(line) === element) {
            missingImportant.push(line);
            break;
          }
        }
      }
    }

    // Restore missing elements
    if (missingCritical.length > 0 || missingImportant.length > 0) {
      const lines = optimized.split('\n');
      const restored: string[] = [];

      // Add missing critical at the start
      if (missingCritical.length > 0) {
        restored.push('## RESTORED CRITICAL REQUIREMENTS');
        restored.push(...missingCritical);
        restored.push('');
      }

      // Add the optimized content
      restored.push(...lines);

      // Add missing critical again at the end
      if (missingCritical.length > 0) {
        restored.push('');
        restored.push('## CRITICAL (RESTORED - FINAL)');
        restored.push(...missingCritical);
      }

      return restored.join('\n');
    }

    return optimized;
  }

  private countTokens(text: string): number {
    // More accurate token estimation
    // Average English word is ~1.33 tokens
    // Punctuation and special characters add tokens

    const words = text.split(/\s+/).length;
    const punctuation = (text.match(/[.,;:!?()[\]{}"'`]/g) || []).length;
    const newlines = (text.match(/\n/g) || []).length;

    // Rough estimation formula
    return Math.ceil(words * 1.33 + punctuation * 0.5 + newlines * 0.2);
  }

  getMetrics(): OptimizationMetrics | null {
    return this.metrics;
  }
}
