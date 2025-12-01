// Loader module exports

export type { LoaderOptions, LoadResult, UnloadResult } from './loader';
export { ContextLoader } from './loader';
export type { ContextMetadata } from './stack';
export { ContextStack } from './stack';
export type { UnloadResult as StrategyUnloadResult, UnloadStrategyOptions } from './strategies';
export {
  BaseUnloadStrategy,
  CompositeStrategy,
  FIFOStrategy,
  LFUStrategy,
  LRUStrategy,
  PriorityStrategy,
  selectForTokenPressure,
  selectIdleContexts,
  UnloadStrategyFactory,
} from './strategies';
export type {
  TokenAllocation,
  TokenPressureResult,
  TokenRedistributionResult,
} from './token-manager';
export { TokenManager } from './token-manager';
