// Context stack management with metadata tracking

import type { Context } from '../types';

export interface ContextMetadata {
  id: string;
  context: Context;
  loadedAt: number;
  lastAccessedAt: number;
  accessCount: number;
  idleTurns: number;
  tokenUsage: number;
  priority: number;
  protected: boolean;
}

export class ContextStack {
  private stack: ContextMetadata[] = [];
  private contextMap: Map<string, ContextMetadata> = new Map();
  private currentTurn = 0;

  /**
   * Push a new context onto the stack
   */
  push(context: Context, tokenUsage = 0, protected_ = false): void {
    const id = context['@context'].id;

    // Remove if already exists (update position)
    if (this.contextMap.has(id)) {
      this.remove(id);
    }

    const metadata: ContextMetadata = {
      id,
      context,
      loadedAt: Date.now(),
      lastAccessedAt: Date.now(),
      accessCount: 1,
      idleTurns: 0,
      tokenUsage,
      priority: this.calculatePriority(context),
      protected: protected_ || this.isProtectedContext(id),
    };

    this.stack.push(metadata);
    this.contextMap.set(id, metadata);
  }

  /**
   * Pop the most recent context from the stack
   */
  pop(): ContextMetadata | undefined {
    // Find the first non-protected context from the end
    for (let i = this.stack.length - 1; i >= 0; i--) {
      if (!this.stack[i].protected) {
        const metadata = this.stack.splice(i, 1)[0];
        this.contextMap.delete(metadata.id);
        return metadata;
      }
    }
    return undefined;
  }

  /**
   * Find a context by ID
   */
  find(id: string): ContextMetadata | undefined {
    return this.contextMap.get(id);
  }

  /**
   * Remove a specific context by ID
   */
  remove(id: string): boolean {
    const metadata = this.contextMap.get(id);
    if (!metadata || metadata.protected) {
      return false;
    }

    const index = this.stack.indexOf(metadata);
    if (index !== -1) {
      this.stack.splice(index, 1);
      this.contextMap.delete(id);
      return true;
    }
    return false;
  }

  /**
   * Get all contexts in the stack
   */
  getAll(): ContextMetadata[] {
    return [...this.stack];
  }

  /**
   * Get all non-protected contexts
   */
  getUnloadable(): ContextMetadata[] {
    return this.stack.filter((m) => !m.protected);
  }

  /**
   * Update access time and reset idle turns for a context
   */
  access(id: string): void {
    const metadata = this.contextMap.get(id);
    if (metadata) {
      metadata.lastAccessedAt = Date.now();
      metadata.accessCount++;
      metadata.idleTurns = 0;
    }
  }

  /**
   * Increment idle turns for all contexts except the accessed one
   */
  incrementIdleTurns(accessedId?: string): void {
    this.currentTurn++;
    for (const metadata of this.stack) {
      if (metadata.id !== accessedId) {
        metadata.idleTurns++;
      } else {
        metadata.idleTurns = 0;
      }
    }
  }

  /**
   * Update token usage for a context
   */
  updateTokenUsage(id: string, tokens: number): void {
    const metadata = this.contextMap.get(id);
    if (metadata) {
      metadata.tokenUsage = tokens;
    }
  }

  /**
   * Get total token usage across all contexts
   */
  getTotalTokenUsage(): number {
    return this.stack.reduce((sum, m) => sum + m.tokenUsage, 0);
  }

  /**
   * Get contexts sorted by least recently used
   */
  getLRU(): ContextMetadata[] {
    return this.getUnloadable().sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
  }

  /**
   * Get contexts sorted by least frequently used
   */
  getLFU(): ContextMetadata[] {
    return this.getUnloadable().sort((a, b) => a.accessCount - b.accessCount);
  }

  /**
   * Get contexts in FIFO order (oldest first)
   */
  getFIFO(): ContextMetadata[] {
    return this.getUnloadable().sort((a, b) => a.loadedAt - b.loadedAt);
  }

  /**
   * Get contexts sorted by priority (lowest priority first for unloading)
   */
  getByPriority(): ContextMetadata[] {
    return this.getUnloadable().sort((a, b) => a.priority - b.priority);
  }

  /**
   * Clear all non-protected contexts
   */
  clearUnprotected(): ContextMetadata[] {
    const removed: ContextMetadata[] = [];
    const protected_ = this.stack.filter((m) => m.protected);
    const unprotected = this.stack.filter((m) => !m.protected);

    for (const metadata of unprotected) {
      this.contextMap.delete(metadata.id);
      removed.push(metadata);
    }

    this.stack = protected_;
    return removed;
  }

  /**
   * Get the size of the stack
   */
  size(): number {
    return this.stack.length;
  }

  /**
   * Check if stack is empty
   */
  isEmpty(): boolean {
    return this.stack.length === 0;
  }

  /**
   * Check if a context is loaded
   */
  has(id: string): boolean {
    return this.contextMap.has(id);
  }

  /**
   * Get current turn number
   */
  getCurrentTurn(): number {
    return this.currentTurn;
  }

  /**
   * Calculate priority for a context based on its type and ID
   */
  private calculatePriority(context: Context): number {
    const id = context['@context'].id;
    const type = context['@context'].type;

    // Priority levels from specification
    if (id === 'root') {
      return 1000;
    }
    if (id.includes('security')) {
      return 100;
    }
    if (id === 'current_working') {
      return 90;
    }
    if (type === 'domain') {
      return 80;
    }
    if (type === 'adr') {
      return 60;
    }
    if (type === 'feature') {
      return 50;
    }
    return 40;
  }

  /**
   * Check if a context should be protected from unloading
   */
  private isProtectedContext(id: string): boolean {
    // Root and security are always protected
    return id === 'root' || id.includes('security');
  }

  /**
   * Get contexts with idle turns exceeding threshold
   */
  getIdleContexts(threshold: number): ContextMetadata[] {
    return this.getUnloadable().filter((m) => m.idleTurns > threshold);
  }

  /**
   * Mark a context as protected or unprotected
   */
  setProtected(id: string, protected_: boolean): void {
    const metadata = this.contextMap.get(id);
    if (metadata && !this.isProtectedContext(id)) {
      // Can't change protection status of root or security
      metadata.protected = protected_;
    }
  }
}
