# Context Engineering Framework v5

## Overview

The Context Engineering Framework is an intelligent, lazy-loading context system that enables Claude to automatically discover and load relevant domain contexts based on the task at hand. This eliminates the need for manual context loading while maintaining token efficiency.

## Quick Start

### For Claude/AI Assistants
1. When starting a task, scan working directories for `context.ai` files
2. Read discovered files to understand domain complexity
3. If task matches `load_if` conditions AND complexity is high, load required contexts
4. Proceed with loaded contexts or continue without if not needed

### For Developers
1. Place `context.ai` files in domain directories
2. Define complexity, load conditions, and required contexts
3. Validate with: `pnpm context:validate`
4. Test with: `pnpm context:evaluate "your task description"`

## Architecture

```
.
├── L0-simplified.md        # Core protocol (lightweight, always loaded)
├── L1/                     # Domain contexts (loaded on-demand)
│   ├── application/
│   ├── business/
│   └── technical/
├── L2/                     # Implementation specs (rarely loaded)
└── schemas/
    └── context-ai.schema.yaml  # Schema definition
```

## Context.ai File Format

Each domain directory can contain a `context.ai` file that defines when and how contexts should be loaded:

```yaml
domain: authentication          # Domain identifier
complexity: high                # low | medium | high
description: JWT-based auth system with role-based access control
load_if:                        # Conditions that trigger loading
  - "implementing auth"
  - "JWT tokens"
  - "user authentication"
contexts:
  required:                     # Always loaded if conditions match
    - L1/application/auth/AI.md
  optional:                     # Loaded if specifically relevant
    - L2/app/auth/ADR-0001-auth-implementation.md
metadata:                       # Optional tracking info
  version: v1.0.0
  author: system
  tags:
    - security
    - critical
```

## Loading Logic

```mermaid
graph TD
    A[Task Arrives] --> B[Scan for context.ai files]
    B --> C{Found files?}
    C -->|No| D[Proceed without context]
    C -->|Yes| E[Read each context.ai]
    E --> F{Task matches load_if?}
    F -->|No| D
    F -->|Yes| G{Check complexity}
    G -->|High| H[Load required contexts]
    G -->|Medium| I[Consider based on scope]
    G -->|Low| D
    H --> J[Execute task with context]
    I --> J
    D --> J
```

## Complexity Guidelines

### High Complexity (Auto-load contexts)
- Security-sensitive operations (auth, permissions, encryption)
- Database schema changes or migrations
- Cross-domain operations (>2 domains)
- Files > 200 LOC or > 6 files affected

### Medium Complexity (Consider loading)
- Standard CRUD operations
- Single domain with dependencies
- 50-200 LOC or 3-6 files
- Integration with external services

### Low Complexity (Skip loading)
- Simple UI changes
- Configuration updates
- < 50 LOC or 1-2 files
- No security implications

## CLI Tools

### Installation
```bash
cd .ai/tools/context-discovery
pnpm install
pnpm build
```

### Commands

#### Validate all context.ai files
```bash
pnpm context:validate
```

#### Discover context.ai files
```bash
pnpm context:discover
```

#### Analyze a directory
```bash
pnpm context:analyze src/server/features/media
# With output
pnpm context:analyze src/server/features/media --output
```

#### Evaluate task loading
```bash
pnpm context:evaluate "implement user authentication"
```

#### Scan project for suggestions
```bash
pnpm context:scan
# Generate files
pnpm context:scan --output-dir .
```

#### Generate usage report
```bash
pnpm context:report
```

## Best Practices

### Creating Context.ai Files

1. **Place strategically**: Put context.ai files at the root of complex domains
2. **Be specific with load_if**: Use clear, searchable phrases
3. **Set appropriate complexity**: Err on the side of higher complexity for critical domains
4. **Keep descriptions concise**: Max 100 characters
5. **Update regularly**: Review and update load_if conditions based on usage

### Load_if Conditions

Good conditions:
- "implementing auth"
- "database migration"
- "file upload"
- "payment processing"

Poor conditions:
- "fix" (too generic)
- "update" (too broad)
- "change something in auth" (too long)

### Context References

Always use relative paths from `.ai/context/`:
- ✅ `L1/application/auth/AI.md`
- ❌ `/home/user/project/.ai/context/L1/application/auth/AI.md`
- ❌ `../L1/application/auth/AI.md`

## Migration Guide

### From v4 (Pattern Matching) to v5 (Discovery)

1. **Update CLAUDE.md**: Point to new simplified L0
2. **Create context.ai files**: Use analyzer to generate initial files
3. **Validate**: Run `pnpm context:validate`
4. **Test**: Use `pnpm context:evaluate` with common tasks
5. **Monitor**: Track loading decisions for optimization

### Gradual Migration

1. Start with high-complexity domains (auth, database, media)
2. Add context.ai files incrementally
3. Both systems can coexist during transition
4. Remove old pattern matching once all domains covered

## Troubleshooting

### Context not loading

1. Check if context.ai exists in working directory
2. Verify task description matches load_if conditions
3. Confirm complexity is set appropriately
4. Validate file with `pnpm context:validate`

### Too many contexts loading

1. Review load_if conditions for over-broad matches
2. Consider lowering complexity for simple domains
3. Split large domains into sub-domains

### Performance issues

1. Enable caching (5-minute default)
2. Limit context file size (< 2000 tokens recommended)
3. Use optional contexts for rarely-needed information

## Advanced Features

### Dynamic Complexity Detection

The analyzer tool can automatically detect complexity based on:
- Lines of code
- File count
- Security patterns
- Cross-domain imports
- Test coverage

### Context Usage Analytics

Track context loading patterns:
```bash
# Generate report
pnpm context:report

# View specific domain stats
pnpm context:analyze src/server/features/media
```

### Integration with CI/CD

Add to your CI pipeline:
```yaml
- name: Validate Context Files
  run: pnpm context:validate
  
- name: Check Context Coverage
  run: pnpm context:scan
```

## Examples

### Example 1: Authentication Task

Task: "Implement JWT token refresh"

1. System finds `/src/app/api/auth/context.ai`
2. Matches condition "JWT tokens"
3. Complexity is "high"
4. Loads `L1/application/auth/AI.md`
5. Proceeds with auth constraints loaded

### Example 2: Simple UI Update

Task: "Change button color"

1. System scans directories
2. No matching load_if conditions
3. Proceeds without loading contexts
4. Completes task efficiently

### Example 3: Cross-Domain Operation

Task: "Add image upload to user profile"

1. Finds both media and auth context.ai files
2. Matches "upload" and "user" conditions
3. Loads both media and auth contexts
4. Handles cross-domain constraints properly

## Appendix

### Schema Definition

See `.ai/context/schemas/context-ai.schema.yaml` for the complete JSON Schema definition.

### Tool Source Code

- Parser: `.ai/tools/context-discovery/parser.ts`
- Analyzer: `.ai/tools/context-discovery/analyzer.ts`
- CLI: `.ai/tools/context-discovery/cli.ts`

### Version History

- v5.0: Context discovery with context.ai files
- v4.0: Pattern matching in L0.md
- v3.0: Hierarchical L0/L1/L2 structure
- v2.0: Domain-based contexts
- v1.0: Monolithic CLAUDE.md

## Support

For issues or suggestions, create an issue in the project repository or consult the development team.