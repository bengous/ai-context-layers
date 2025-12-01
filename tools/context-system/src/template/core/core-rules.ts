export const CORE_RULE_00_AI = `---
description: Use /AI.md as the source of truth for this project
globs:
  - "**/*"
alwaysApply: true
---

Use \`/AI.md\` as the canonical guidelines for this repo.
- Apply its Non‑negotiables, How‑to, and Reference.
- Respect NEVER constraints. If any instruction conflicts with \`/AI.md\` or L2 specs, stop and ask.
- Pause and propose architecture if change exceeds thresholds in \`/AI.md\` (> 200 LOC or > 6 files), using judgment.
- Product context: see \`docs/product/aim.md\`.
`;

export const CORE_RULE_E2E = `---
description: E2E testing patterns, timeouts, factories, and upload rules
globs:
  - "tests/e2e/**"
alwaysApply: false
---

Refer to \`@.ai/L1/testing/e2e/AI.md\` for POM usage, timeouts, error handling, and factories.
- Use test factories for file uploads; ensure unique test data to avoid collisions.
- Prefer data-testid/roles selectors and put waits inside page methods.
`;
