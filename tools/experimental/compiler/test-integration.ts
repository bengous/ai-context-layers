#!/usr/bin/env node

/**
 * Simple integration test to verify the compiler pipeline works
 */

import { ContextCompiler, ContextParser, ContextValidator } from './src';

// Simple valid YAML
const testYaml = `
"@context":
  type: "domain"
  id: "test"
  version: "1.0.0"

"!constraints":
  always:
    - "Be helpful"
    - "Be accurate"
`;

try {
  // Test individual components first
  const parser = new ContextParser();
  const validator = new ContextValidator();
  const compiler = new ContextCompiler();
  const ast = parser.parse(testYaml);

  // Step 2: Validate
  const context = validator.validate(ast);

  // Step 3: Compile
  const _prompt = compiler.compile(context, 'claude');
} catch (error) {
  if (error instanceof Error) {
  }
  process.exit(1);
}
