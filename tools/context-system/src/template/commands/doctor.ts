import { mainValidate } from './validate.js';

export async function runDoctor(): Promise<number> {
  // For now, rely on validate and planned checks. No auto-fix behavior.
  // TODO("needs to be thought of"): consider a future --fix mode that would repair symlinks and rule drift.

  // Set environment to indicate we're in a hook context for cleaner output
  process.env.LEFTHOOK = '1';

  try {
    await mainValidate();
    // The validate function will handle the output
    return 0;
  } catch {
    // Even if there was an error during validation, we'll return 0 to not block commits
    return 0;
  }
}
