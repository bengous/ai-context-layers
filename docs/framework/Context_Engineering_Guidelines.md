# Context Engineering Guidelines

Practical patterns for AI-assisted development with hierarchical context management.

> This guide distills research and experimentation into actionable guidelines.

---

## Philosophy

- **Knowledge, not prose.** Context files are knowledge architecture, not essays. Aim for fast uptake and stable constraints.
- **Hierarchy beats sprawl.** Keep: `L0` (root) → `L1` (domain) → `L2` (implementation). Minimize depth.
- **Lazy loading.** Add context only when you hit friction. Let patterns emerge.

---

## The How-to / Reference Split

Every context file benefits from separating:

- **How-to:** Steps for common tasks (doing)
- **Reference:** Rules, constraints, facts (knowing)

This reduces prompt confusion and makes contexts scannable.

---

## Implementation Phases

**Phase 1 — Foundation**
- Create root context with core constraints
- Identify natural domains (auth, api, testing...)

**Phase 2 — Domains**
- Add domain contexts only when friction occurs
- Keep each file short, link to L2/ADRs at the end

**Phase 3 — Features (optional)**
- Only if a feature spans multiple files with special constraints

---

## The Lazy Principle

**Generate minimum code to solve the current problem.**

- Start minimal; pause and propose architecture if approaching complexity
- **3-Strike Rule:** Inline once, inline twice, extract on third use
- **Composition > Generation:** Reuse utilities, prefer small composable parts

---

## Decision Trees

**When to create a new context file:**
```
New work area
├─ New domain? → create domain context
├─ Complex feature (>3 files, special constraints)? → feature context
└─ Otherwise → use parent context
```

**Agent orchestration:**
```
Human Orchestrator
├─ Base Agent — executes tasks
├─ Scout — rapid exploration, PoCs
└─ Specialist — focused implementation
```

Keep Scout and Specialist in separate sessions to avoid instruction collisions.

---

## Key Patterns

### Hierarchical Inheritance
Root → Domain → Feature. Each child inherits constraints and adds only what's necessary. Children may tighten rules, never loosen.

### Problem-First Documentation
Every context begins with the problem statement. No vague goals.

### Edge Emphasis
Put critical constraints at the **start** and echo a 1-2 line reminder at the **end**. This leverages attention patterns (models attend most to edges).

```
[ HOT  ] Task + constraints + file pointers
[ WARM ] Patterns, references, examples
[ COLD ] Templates + 1-2 line reminder (echo)
```

### Sequential Swarm (Solo Dev)
1. Generate 5-10 approaches to the problem
2. Score for simplicity, maintainability, performance
3. Self-consistency vote → pick winner
4. Implement; log why others were rejected

---

## ADR Integration

- Keep ADRs in a dedicated location (e.g., `L2/`)
- In domain contexts, add a footer listing relevant ADRs
- Link only decisions that actively constrain that domain
- Load ADRs on-demand, not upfront

---

## Claude Meta-Instructions

Confirmed triggers for Claude models:

| Trigger | Effect |
|---------|--------|
| `think` | Extended thinking |
| `think hard/harder` | More thinking budget |
| `ultrathink` | Maximum thinking |
| `IMPORTANT:` / `YOU MUST` | Stricter adherence |

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| Agent keeps asking clarification | Trim task to 3 bullets, add file pointers |
| Code bloat | Enforce lazy principle, add pause thresholds |
| Pattern drift | Move rules to Reference, link ADR |
| Long noisy sessions | Start fresh with short task header |
| Conflicting instructions | Stop and ask (don't guess) |

---

## Task Header Template

```
TASK: {one line}
WIN: {3 bullets}
TOUCH: {files/dirs}
NEVER: {hard constraints}

(REMINDER) Never commit plaintext secrets
```

---

*These guidelines evolve with real usage. Update after actual work, not speculation.*
