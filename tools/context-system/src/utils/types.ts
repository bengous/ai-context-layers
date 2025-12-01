// Shared types used across multiple modules

export interface Guardrails {
  precedence: unknown;
  thresholds: unknown;
  critical_echo: unknown;
  policy: unknown;
  version: string | number | unknown;
  [key: string]: unknown;
}

// File system related types
export type FileInfo = {
  path: string;
  content: string;
  size: number;
};

// Common result types
export type Result<T> = {
  success: boolean;
  data?: T;
  error?: string;
};
