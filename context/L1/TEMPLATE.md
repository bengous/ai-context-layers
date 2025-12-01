# L1 Context Template V5

> Domain-specific guidance that preserves essential information while reducing redundancy

## Structure

```markdown
---
name: domain-name                  # Unique domain identifier (e.g., auth, testing, api)
description: "One-line purpose statement for this L1 context"
tags:                              # Optional categorization (can be empty for now)
  - tag1                           # Use list format even if empty
globs:                             # File ownership patterns
  - src/**pattern1**
  - src/**pattern2/**
---

## Constraints
!NEVER: brief-id → full explanation of what never to do
!ALWAYS: brief-id → full requirement that must always be followed

## Patterns  
@USE: framework/library → why and how to use it
@CRITICAL: security-concern → why this is critical for this domain
@AVOID: antipattern → what to avoid and why

## Playbooks (optional)
- **Scenario name**: Step-by-step approach for common scenarios
- **Another scenario**: How to handle this specific case

## L2
(Future implementation details will live here)
```

## Field Explanations

### Core Frontmatter (All Required)
- **name**: Unique domain identifier (singular, e.g., `auth`, not `authentication`)
- **description**: One-line purpose statement (from original HTML comment)
- **tags**: Flexible categorization (use list format even if empty for now)
- **globs**: File patterns this L1 owns (always use list format with `-`)

### Why These Changes
- **name instead of tags[0]**: Clear separation between identity and categorization
- **No load field**: L0 already defines AUTO/DEFER/STOP in pattern table
- **Consistent list format**: Always use `-` for lists (tags, globs)
- **L2 clarification**: Future implementation details, NOT ADRs

### Constraints (!NEVER/!ALWAYS)
- Use brief memorable ID before arrow
- Full explanation after arrow
- Domain-specific rules only
- Preserve ALL constraints from original

### Patterns (@USE/@CRITICAL/@AVOID)
- **@USE**: Frameworks, libraries, or patterns to use
- **@CRITICAL**: Security or architectural concerns
- **@AVOID**: Anti-patterns or approaches to avoid
- Include explanation after arrow
- Preserve ALL patterns from original

### Playbooks
- Preserve ALL scenario-based guidance
- Step-by-step approaches for common tasks
- Implementation patterns specific to domain

### L2 Section
- Placeholder for future implementation details
- Will live under L1: `.ai/L1/domain-name/L2/`
- NOT ADRs (those remain separate decision records)

## Context Hierarchy Clarification

```
L0: Framework rules (root AI.md)
L1: Domain guidance (this template)
L2: Implementation details (future - under L1)
ADRs: Decision records (separate system)
```

### The Distinction
- **L1**: HOW to approach this domain (constraints, patterns, playbooks)
- **L2**: HOW we implemented specific things (future, more detailed)
- **ADRs**: WHY we made certain decisions (historical record)

## Inline Hints (Future)
Source files will be able to reference contexts:
```typescript
/*** L1: auth, L2: [patterns, validation], ADR: [0002] ***/
export async function validateSession() { 
  // implementation
}
```

## Migration Guidelines
When converting from old format:
1. Extract name from file path (e.g., `/L1/application/auth/` → `name: auth`)
2. Extract description from HTML comment
3. Convert constraints to !NEVER/!ALWAYS with arrow format
4. Convert patterns to @USE/@CRITICAL/@AVOID with arrow format
5. Preserve ALL playbooks and scenarios
6. Use consistent list format with `-`
7. Leave tags empty for now (we'll define them later)
8. Add L2 placeholder section

## Validation Checklist
- [ ] Name matches domain folder
- [ ] Description is clear one-line purpose
- [ ] Tags use list format (even if empty)
- [ ] Globs use list format with `-`
- [ ] ALL constraints preserved with arrow format
- [ ] ALL patterns preserved with arrow format  
- [ ] ALL playbooks preserved
- [ ] No load field
- [ ] L2 section present (as placeholder)
- [ ] No redundancy with root AI.md