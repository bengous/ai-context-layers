// Token budget management for context loading

import type { ContextMetadata } from './stack';

export interface TokenAllocation {
  root: number;
  activeDomains: number;
  adrs: number;
  buffer: number;
}

export interface TokenPressureResult {
  usageRatio: number;
  totalUsed: number;
  totalBudget: number;
  tokensToFree: number;
  pressure: 'low' | 'medium' | 'high' | 'critical';
}

export interface TokenRedistributionResult {
  compressed: string[];
  deduplicated: string[];
  tokensRecovered: number;
}

export class TokenManager {
  private readonly DEFAULT_BUDGET = 8000;

  private readonly DEFAULT_ALLOCATION: TokenAllocation = {
    root: 500,
    activeDomains: 3000,
    adrs: 1500,
    buffer: 3000,
  };

  private totalBudget: number;
  private allocation: TokenAllocation;
  private usageByContext: Map<string, number> = new Map();

  constructor(budget?: number, allocation?: Partial<TokenAllocation>) {
    this.totalBudget = budget ?? this.DEFAULT_BUDGET;
    this.allocation = { ...this.DEFAULT_ALLOCATION, ...allocation };

    // Validate allocation doesn't exceed budget
    const totalAllocation = Object.values(this.allocation).reduce((sum, val) => sum + val, 0);
    if (totalAllocation > this.totalBudget) {
      // Scale down allocations proportionally
      const scale = this.totalBudget / totalAllocation;
      for (const key in this.allocation) {
        this.allocation[key as keyof TokenAllocation] = Math.floor(
          this.allocation[key as keyof TokenAllocation] * scale
        );
      }
    }
  }

  /**
   * Update token usage for a context
   */
  updateUsage(contextId: string, tokens: number): void {
    this.usageByContext.set(contextId, tokens);
  }

  /**
   * Get token usage for a specific context
   */
  getUsage(contextId: string): number {
    return this.usageByContext.get(contextId) ?? 0;
  }

  /**
   * Calculate total token usage across all contexts
   */
  getTotalUsage(): number {
    return Array.from(this.usageByContext.values()).reduce((sum, val) => sum + val, 0);
  }

  /**
   * Calculate token pressure and determine if unloading is needed
   */
  calculatePressure(): TokenPressureResult {
    const totalUsed = this.getTotalUsage();
    const usageRatio = totalUsed / this.totalBudget;

    let pressure: 'low' | 'medium' | 'high' | 'critical';
    let tokensToFree = 0;

    if (usageRatio < 0.6) {
      pressure = 'low';
    } else if (usageRatio < 0.8) {
      pressure = 'medium';
    } else if (usageRatio < 0.9) {
      pressure = 'high';
      // Try to get back to 70% usage
      tokensToFree = totalUsed - this.totalBudget * 0.7;
    } else {
      pressure = 'critical';
      // Try to get back to 60% usage
      tokensToFree = totalUsed - this.totalBudget * 0.6;
    }

    return {
      usageRatio,
      totalUsed,
      totalBudget: this.totalBudget,
      tokensToFree: Math.max(0, tokensToFree),
      pressure,
    };
  }

  /**
   * Suggest contexts to unload based on token pressure
   */
  suggestUnloads(contexts: ContextMetadata[], except?: string[]): ContextMetadata[] {
    const pressure = this.calculatePressure();

    if (pressure.pressure === 'low' || pressure.pressure === 'medium') {
      return [];
    }

    // Filter out protected and excepted contexts
    const candidates = contexts.filter((c) => {
      if (c.protected) {
        return false;
      }
      if (except?.includes(c.id)) {
        return false;
      }
      return true;
    });

    // Sort by token usage per priority ratio (unload low priority, high token contexts first)
    candidates.sort((a, b) => {
      const ratioA = a.tokenUsage / (a.priority + 1);
      const ratioB = b.tokenUsage / (b.priority + 1);
      return ratioB - ratioA;
    });

    // Select contexts until we free enough tokens
    const toUnload: ContextMetadata[] = [];
    let tokensFreed = 0;

    for (const context of candidates) {
      if (tokensFreed >= pressure.tokensToFree) {
        break;
      }
      toUnload.push(context);
      tokensFreed += context.tokenUsage;
    }

    return toUnload;
  }

  /**
   * Check if adding new tokens would exceed budget
   */
  canAllocate(tokens: number): boolean {
    return this.getTotalUsage() + tokens <= this.totalBudget;
  }

  /**
   * Get available token budget
   */
  getAvailableTokens(): number {
    return Math.max(0, this.totalBudget - this.getTotalUsage());
  }

  /**
   * Estimate token usage for a context based on its type and content
   */
  estimateTokens(context: unknown): number {
    // Simple estimation based on JSON string length
    // In reality, this would use a proper tokenizer
    const jsonStr = JSON.stringify(context);
    // Rough estimate: 4 characters = 1 token
    return Math.ceil(jsonStr.length / 4);
  }

  /**
   * Get token allocation for a context type
   */
  getAllocationForType(type: 'root' | 'domain' | 'adr' | 'feature'): number {
    switch (type) {
      case 'root':
        return this.allocation.root;
      case 'domain':
        return Math.floor(this.allocation.activeDomains / 3); // Assume 3 active domains
      case 'adr':
        return Math.floor(this.allocation.adrs / 5); // Assume 5 ADRs
      case 'feature':
        return 200; // Small allocation for features
      default:
        return 100;
    }
  }

  /**
   * Perform token redistribution through compression and deduplication
   */
  redistribute(contexts: ContextMetadata[]): TokenRedistributionResult {
    const compressed: string[] = [];
    const deduplicated: string[] = [];
    let tokensRecovered = 0;

    // Simulate compression by identifying contexts with verbose content
    for (const context of contexts) {
      const originalTokens = context.tokenUsage;

      // Check if context has compressible content (constraints, procedures)
      if (context.context['!constraints'] || context.context['~procedures']) {
        // Simulate 20% compression
        const newTokens = Math.floor(originalTokens * 0.8);
        const saved = originalTokens - newTokens;

        if (saved > 50) {
          // Only compress if we save significant tokens
          compressed.push(context.id);
          tokensRecovered += saved;
          this.updateUsage(context.id, newTokens);
          context.tokenUsage = newTokens;
        }
      }
    }

    // Check for duplicate content across contexts
    const contentHashes = new Map<string, string[]>();

    for (const context of contexts) {
      // Create a simple hash of constraints and procedures
      const constraintsHash = JSON.stringify(context.context['!constraints'] ?? {});
      const proceduresHash = JSON.stringify(context.context['~procedures'] ?? {});
      const contentHash = `${constraintsHash}|${proceduresHash}`;

      if (!contentHashes.has(contentHash)) {
        contentHashes.set(contentHash, []);
      }
      contentHashes.get(contentHash)?.push(context.id);
    }

    // Mark duplicates for deduplication
    for (const [, contextIds] of contentHashes) {
      if (contextIds.length > 1) {
        // Keep the first, mark others as deduplicated
        for (let i = 1; i < contextIds.length; i++) {
          const context = contexts.find((c) => c.id === contextIds[i]);
          if (context) {
            deduplicated.push(context.id);
            // Reduce token usage by 70% for deduplicated content
            const saved = Math.floor(context.tokenUsage * 0.7);
            tokensRecovered += saved;
            const newTokens = context.tokenUsage - saved;
            this.updateUsage(context.id, newTokens);
            context.tokenUsage = newTokens;
          }
        }
      }
    }

    return {
      compressed,
      deduplicated,
      tokensRecovered,
    };
  }

  /**
   * Reset token usage tracking
   */
  reset(): void {
    this.usageByContext.clear();
  }

  /**
   * Get detailed token usage statistics
   */
  getStatistics(): {
    totalBudget: number;
    totalUsed: number;
    available: number;
    usageByContext: Map<string, number>;
    allocation: TokenAllocation;
    pressure: TokenPressureResult;
  } {
    return {
      totalBudget: this.totalBudget,
      totalUsed: this.getTotalUsage(),
      available: this.getAvailableTokens(),
      usageByContext: new Map(this.usageByContext),
      allocation: { ...this.allocation },
      pressure: this.calculatePressure(),
    };
  }

  /**
   * Set total token budget
   */
  setBudget(budget: number): void {
    this.totalBudget = budget;
  }

  /**
   * Update token allocation
   */
  setAllocation(allocation: Partial<TokenAllocation>): void {
    this.allocation = { ...this.allocation, ...allocation };
  }
}
