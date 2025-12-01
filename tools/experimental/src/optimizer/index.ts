// Optimizer module exports
// Token optimization and attention positioning for Dynamic Context Language

export { AttentionOptions, AttentionPositioner, AttentionRule, Priority } from './attention';
export { Deduplicator, DedupOptions, groupSimilarConstraints } from './dedup';
// Re-export main optimizer as default
export {
  OptimizationMetrics,
  Optimizer,
  Optimizer as default,
  OptimizerOptions,
} from './optimizer';

// Convenience function for quick optimization
import { Optimizer as OptimizerClass, type OptimizerOptions as OptimizerOpts } from './optimizer';

export function optimize(prompt: string, options?: OptimizerOpts): string {
  const optimizer = new OptimizerClass(options);
  return optimizer.optimize(prompt);
}
