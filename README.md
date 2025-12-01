# AI Context Layers

> **Archive of a context engineering exploration (2025)**
>
> This repo accompanies the article ["L'odyssée du contexte"](https://bengous.github.io/IdeAs/journal/fr/context-odyssey).
> It documents Phases 1-4 of the journey. I now use a simpler approach (Phase 5: a single `AI.md` constitution file).

## Status: Educational Archive

This code is published for **learning purposes**, not as a maintained product. It represents my exploration of hierarchical context management for AI assistants—an approach I've since simplified.

Feel free to explore, learn, and fork.

---

## What's Inside

This repo contains the artifacts from my context engineering journey:

| Phase | What | Where |
|-------|------|-------|
| **1. L0/L1/L2 Kernel** | Hierarchical context with regex routing | `context/` |
| **2. DCL Compiler** | YAML-based DSL with EBNF grammar | `tools/experimental/compiler/` |
| **4. context.ai + MCP** | Lazy-loading via MCP server | `tools/context-system/` |

Phase 3 (distributed tags) was a transitional concept that didn't survive as code.
Phase 5 (simple constitution) is just a single `AI.md` file—no framework needed.

---

## The Core Idea

AI assistants working on large codebases face a dilemma:
- **Too much context** = token waste, diluted focus
- **Too little context** = missed constraints, repeated mistakes

This framework organizes project knowledge into layers:

```
L0 (Always loaded)     → Core rules, complexity thresholds
L1 (Loaded on-demand)  → Domain constraints (auth, api, testing...)
L2 (Rarely loaded)     → Implementation details, ADRs
```

The AI reads L0, pattern-matches the task, and loads only relevant L1 contexts.

---

## Architecture

```
.
├── context/
│   ├── L0.md                    # Core protocol
│   ├── L1/
│   │   ├── TEMPLATE.md          # How to write L1 contexts
│   │   └── examples/            # auth, api, testing
│   └── L2/
│       └── examples/            # ADR examples
├── tools/
│   ├── context-system/          # CLI + MCP server
│   └── experimental/
│       └── compiler/            # DCL compiler (POC)
└── docs/
    ├── vision/                  # Framework philosophy
    └── framework/               # Engineering guidelines
```

---

## The L0/L1/L2 System

### L0: Decision Engine

Defines complexity thresholds and pattern matching:

```markdown
| Pattern | L1 Context | Load |
|---------|------------|------|
| /\bauth\b/i | auth | AUTO |
| /\b(test\|spec)\b/i | testing | AUTO |
| /\bAPI\b/i | api | DEFER |
```

### L1: Domain Constraints

Each L1 context contains constraints, patterns, and playbooks:

```markdown
---
name: auth
globs: [src/**/auth/**]
---

## Constraints
!NEVER: plaintext-secrets → Store passwords in plaintext
!ALWAYS: hash-passwords → Use bcrypt/argon2
```

### L2: Implementation Details

ADRs (Architecture Decision Records) explaining the "why":

```markdown
# ADR-0001: Session Strategy
Status: Accepted
Decision: JWT hybrid (short access + long refresh tokens)
```

---

## The DCL Compiler (Experimental)

An attempt to treat context as code with a custom DSL:

```yaml
@context[domain:auth]:
  !constraints:
    never: [commit_secrets, raw_sql]
  ~procedures:
    add_endpoint: [validate, authorize, audit]
```

See `tools/experimental/compiler/` for the full implementation with EBNF grammar, parser, and optimizer.

**Lesson learned**: LLMs are already natural language compilers. Forcing them to read pseudo-code added friction without improving intelligence.

---

## CLI & MCP Server

```bash
pnpm validate          # Validate context files
pnpm doctor            # Run diagnostics
pnpm scaffold <name>   # Create new L1 context
pnpm mcp-server        # Start MCP server
```

---

## What I Use Now (Phase 5)

After all this exploration, I use a single `AI.md` file:

```markdown
# Constitution

## NEVER
- Commit secrets
- Violate layer boundaries
- Throw in domain (return Result<T, E>)

## Architecture
[Brief description of layers and their rules]
```

That's it. Modern models (Claude 3.5+) don't need complex routing—they need clear constraints.

---

## Learn More

- [L'odyssée du contexte](https://bengous.github.io/IdeAs/journal/fr/context-odyssey) - The full journey
- `docs/vision/VISION.md` - Framework philosophy
- `docs/framework/Context_Engineering_Guidelines.md` - Practical patterns

---

## Requirements

- Node.js >= 22.0.0
- pnpm >= 9

## License

MIT
