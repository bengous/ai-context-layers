// Validator Module Exports
// Phase 2: Zod validation for parsed AST

// Re-export schema from base types for convenience
export { ContextSchema } from '../types';

// Export types
export type {
  ConstraintValidation,
  Context,
  ExtendedValidationResult,
  ValidatedContext,
  ValidationError,
  ValidationResult,
  ValidatorOptions,
} from './types';
// Export validator implementation
export { ContextValidator, validate } from './validator';
