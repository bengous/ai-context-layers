# DCL Compiler (Experimental)

Dynamic Context Language compiler - a DSL for declarative AI context management.

> **Status**: Experimental / POC. API may change.

## What is DCL?

DCL (Dynamic Context Language) is a YAML-based DSL that lets you declaratively define:
- **Context inheritance** (`^inherit`)
- **Constraints** (`!constraints`) - never/always rules, thresholds
- **Procedures** (`~procedures`) - step-by-step playbooks
- **Triggers** (`&triggers`) - when to load context (paths, imports, patterns, keywords)
- **Emit directives** (`@emit`) - how to output context (position, priority, mode)
- **Dependencies** (`>dependencies`) - ADRs and related domains

## Example

```yaml
@context:
  type: domain
  id: auth
  version: "1.0"

^inherit: [security-base]

!constraints:
  never:
    - "Store plaintext passwords"
    - "Skip input validation"
  always:
    - "Use bcrypt for hashing"
  threshold:
    loc: 200
    files: 6
    action: pause

&triggers:
  paths:
    include: ["src/**/auth/**"]
  keywords:
    strong: ["authentication", "login", "session"]
    weak: ["user", "token"]

~procedures:
  add-auth-route:
    steps:
      - "Check existing middleware"
      - "Add rate limiting"
      - "Log auth events"
    validate:
      - "Run auth tests"

@emit:
  priority: critical
  mode: normal
```

## Architecture

```
compiler/
├── src/
│   ├── parser/      # YAML → AST (EBNF grammar)
│   ├── compiler/    # AST → compiled output
│   ├── optimizer/   # Token optimization, deduplication
│   ├── loader/      # Context loading strategies
│   └── triggers/    # Trigger evaluation
├── schema/
│   ├── syntax.ebnf  # Formal grammar
│   └── *.yaml       # Schema definitions
└── tests/
```

## Grammar

See `schema/syntax.ebnf` for the complete EBNF grammar.

Key constructs:
- `@context` - Header with type, id, metadata
- `^inherit` - Parent context inheritance
- `!constraints` - Rules (never/always/threshold)
- `~procedures` - Named step sequences
- `&triggers` - Loading conditions
- `@emit` - Output directives
- `>dependencies` - Related ADRs/domains

## Usage

```typescript
import { parse } from './src/parser';
import { compile } from './src/compiler';

const ast = parse(yamlContent);
const output = compile(ast);
```

## Why DCL?

The L0/L1/L2 Markdown format is human-readable but:
- No formal validation
- No inheritance/composition
- No conditional loading logic

DCL adds programmatic control while staying declarative.

## Status

This is experimental. The core framework uses Markdown (L0/L1/L2).
DCL is for advanced use cases requiring:
- Context inheritance
- Programmatic triggers
- Token optimization
- Formal validation
