# L2 Specifications

L2 contains implementation details and Architecture Decision Records (ADRs).

## Structure

```
L2/
├── architecture/     # Architectural patterns, migrations
├── technical/        # Database, infrastructure decisions
├── workflow/         # CI/CD, development processes
├── app/              # Application-specific decisions
└── examples/         # Example ADRs to copy
```

## ADR Format

Each ADR follows this structure:

```markdown
# ADR-NNNN: Title

## Status
Proposed | Accepted | Deprecated | Superseded by ADR-XXXX

## Context
What is the issue? Why do we need to make this decision?

## Decision
What did we decide? Be specific.

## Rationale
Why this choice over alternatives?

## Consequences
What are the trade-offs? What needs to change?

## Implementation Notes
Code examples, configuration, migration steps.

## References
Links to L1 contexts, external docs, related ADRs.
```

## When to Create L2 Specs

- **Architectural decisions** that affect multiple components
- **Technology choices** (database, framework, library)
- **Breaking changes** that require migration
- **Security decisions** that need documentation

## Naming Convention

`ADR-NNNN-kebab-case-title.md`

Example: `ADR-0001-session-strategy.md`

## Precedence

- Newer ADRs supersede older ones (unless they weaken security)
- Reference the superseded ADR in the new one
