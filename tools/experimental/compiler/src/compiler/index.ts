// Compiler module - Phase 3 implementation
// Transforms validated Context objects into optimized prompts

export { CompilationTarget, ContextCompiler } from './compiler';
export { ContextTransformer, TransformationResult } from './transformer';

import type { Context } from '../types';
import type { CompilationTarget } from './compiler';
// Main compile function for convenience
import { ContextCompiler } from './compiler';

export function compile(context: Context, target: CompilationTarget = 'claude'): string {
  const compiler = new ContextCompiler();
  return compiler.compile(context, target);
}
