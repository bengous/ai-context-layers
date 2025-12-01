# Context System v3.0

**Unified Context Management System** - All context operations in one package.

## Features

This consolidated package combines all context-related functionality:

- 🔍 **Context Loading** - Pattern-based context discovery and loading
- 📝 **Template Engine** - Generate and validate AI context files  
- 🔗 **Dependency Validation** - Check for circular dependencies and issues
- 🔌 **MCP Server** - Tool integration for Claude and other AI systems
- 📊 **Statistics & Reports** - Comprehensive analysis and reporting

## Installation

```bash
cd .ai/tools/context-system
pnpm install
pnpm run build
```

## CLI Usage

### Context Operations

```bash
# Load contexts for a task
context-system context load "implement authentication" --deep

# Discover all context.ai files
context-system context discover

# Test pattern matching
context-system context test "media upload"
```

### Template Operations

```bash
# Generate AI context files
context-system generate

# Validate context structure
context-system validate

# Check for drift
context-system check

# Prune obsolete files
context-system prune

# Run health checks
context-system doctor

# List ADRs
context-system list-adrs
```

### Dependency Operations

```bash
# Check circular dependencies
context-system deps check

# Full validation report
context-system deps validate

# Find unused contexts
context-system deps unused

# Show statistics
context-system deps stats
```

### MCP Server

```bash
# Start MCP server on port 3000
context-system server

# Custom port
context-system server --port 8080
```

## Programmatic API

```typescript
import { 
  ContextLoader, 
  DependencyValidator,
  executeGenerate,
  startMCPServer 
} from '@ai-tools/context-system';

// Load contexts
const loader = new ContextLoader();
const result = await loader.load({
  task: 'implement feature',
  loadDeep: true
});

// Validate dependencies
const validator = new DependencyValidator();
const validation = await validator.validateAll();

// Start MCP server
startMCPServer(3000);
```

## MCP Tools

The system provides 5 MCP tools accessible via the server:

1. **ReadContext** - Read and parse context.ai files
2. **ValidateContext** - Validate file structure
3. **LoadContextForTask** - Load contexts by task
4. **GetContextContent** - Retrieve pathway contents
5. **DiscoverContexts** - Find all context files

## Architecture

```
context-system/
├── src/
│   ├── core/       # Context loading logic
│   ├── template/   # Template generation
│   ├── validator/  # Dependency validation
│   ├── mcp/        # MCP server & tools
│   ├── cli/        # Unified CLI
│   └── utils/      # Shared utilities
└── dist/           # Compiled output
```

## Migration from Previous Tools

This package replaces:
- `context-loader` → Use `context-system context` commands
- `template-engine` → Use `context-system generate/validate` commands  
- `dependency-validator` → Use `context-system deps` commands
- `config-commands` → All integrated into unified CLI

## Configuration

The system uses the same configuration as before:
- Context files: `context.ai` in YAML format
- Template files: L1/L2 structure in `.ai/context/`
- MCP config: `.claude/mcp-servers.json`

## Benefits

- **Single Package** - One install, one build, one deployment
- **Unified CLI** - Consistent command interface
- **Shared Types** - No duplicate type definitions
- **Better Performance** - Shared dependencies and caching
- **Easier Maintenance** - All code in one place

## License

MIT