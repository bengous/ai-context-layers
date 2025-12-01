// Validator Types for Dynamic Context Language
// Re-exports and validation-specific types

import type { z } from 'zod';
import type { Context } from '../types';

// Re-export Context type from base types
export type { Context } from '../types';

// Validated context is just a Context that has passed validation
export type ValidatedContext = Context;

// Validation result type
export type ValidationResult = z.SafeParseReturnType<Context, Context>;

// Validation error with detailed information
export interface ValidationError {
  path: string[];
  message: string;
  code: string;
  expected?: string;
  received?: string;
}

// Extended validation result with formatted errors
export interface ExtendedValidationResult {
  success: boolean;
  data?: ValidatedContext;
  errors?: ValidationError[];
}

// Validator options
export interface ValidatorOptions {
  strict?: boolean; // Fail on unknown properties
  allowPartial?: boolean; // Allow partial validation for incomplete contexts
  validateInheritance?: boolean; // Check if inherited contexts exist
}

// Constraint tightening validation
export interface ConstraintValidation {
  canTighten(parent: Context, child: Context): boolean;
  getTighteningErrors(parent: Context, child: Context): string[];
}
