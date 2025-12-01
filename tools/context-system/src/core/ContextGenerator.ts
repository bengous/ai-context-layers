import * as fs from 'node:fs/promises';
import * as path from 'node:path';

/**
 * Generate and scaffold new context files
 */
export class ContextGenerator {
  private readonly projectRoot: string;
  private readonly contextDir: string;

  constructor(projectRoot?: string, contextDir?: string) {
    this.projectRoot = projectRoot || process.cwd();
    this.contextDir = contextDir || '.ai/context';
  }

  /**
   * Scaffold a new L1 domain context
   */
  async scaffoldL1Domain(
    domain: string,
    options: {
      description?: string;
      tags?: string[];
      force?: boolean;
      dryRun?: boolean;
    } = {}
  ): Promise<void> {
    const { force = false, dryRun = false } = options;
    const destDir = path.join(this.projectRoot, this.contextDir, 'L1', domain);
    const destFile = path.join(destDir, 'AI.md');

    // Check if exists
    const exists = await fs
      .stat(destFile)
      .then(() => true)
      .catch(() => false);
    if (exists && !force) {
      throw new Error(`L1 context already exists: ${destFile}`);
    }

    if (!dryRun) {
      await fs.mkdir(destDir, { recursive: true });

      const content = this.generateL1Template(domain, options);
      await fs.writeFile(destFile, content, 'utf8');
    }
  }

  /**
   * Scaffold a new L2 specification
   */
  async scaffoldL2Spec(
    domain: string,
    spec: string,
    options: {
      description?: string;
      parentL1?: string;
      force?: boolean;
      dryRun?: boolean;
    } = {}
  ): Promise<void> {
    const { force = false, dryRun = false } = options;
    const destDir = path.join(this.projectRoot, this.contextDir, 'L2', domain);
    const destFile = path.join(destDir, `${spec}.md`);

    // Check if exists
    const exists = await fs
      .stat(destFile)
      .then(() => true)
      .catch(() => false);
    if (exists && !force) {
      throw new Error(`L2 spec already exists: ${destFile}`);
    }

    if (!dryRun) {
      await fs.mkdir(destDir, { recursive: true });

      const content = this.generateL2Template(domain, spec, options);
      await fs.writeFile(destFile, content, 'utf8');
    }
  }

  /**
   * Generate context.ai file for a directory
   */
  async generateContextFile(
    dirPath: string,
    options: {
      domain: string;
      description: string;
      loadIf?: string[];
      immediate?: string[];
      deep?: string[];
      parent?: string;
    }
  ): Promise<void> {
    const destFile = path.join(dirPath, 'context.ai');

    const content = `domain: ${options.domain}
description: ${options.description}
load_if:
${(options.loadIf || []).map((p) => `  - "${p}"`).join('\n')}
pathways:
  immediate:
${(options.immediate || []).map((p) => `    - ${p}`).join('\n')}
  deep:
${(options.deep || []).map((p) => `    - ${p}`).join('\n')}
  parent: ${options.parent || 'null'}
`;

    await fs.writeFile(destFile, content, 'utf8');
  }

  private generateL1Template(
    domain: string,
    options: { description?: string; tags?: string[] }
  ): string {
    const tags = options.tags || ['domain', domain];
    const description = options.description || `${domain} domain context`;

    return `---
tags: [${tags.join(', ')}]
load: AUTO
---

# ${domain} Domain

${description}

## Purpose
<!-- description: ${description} -->

## Patterns
<!-- globs:
  - "src/${domain}/**"
-->

## Architecture
- Domain boundaries
- Key abstractions
- Integration points

## Guidelines
- Domain-specific rules
- Best practices
- Common patterns

## References
- Related L2 specs
- External documentation
`;
  }

  private generateL2Template(
    domain: string,
    spec: string,
    options: { description?: string; parentL1?: string }
  ): string {
    const description = options.description || `${spec} specification`;
    const parentL1 = options.parentL1 || domain;

    return `# ${spec} Specification

Parent: L1/${parentL1}/AI.md

## Overview
${description}

## Requirements
- Functional requirements
- Non-functional requirements
- Constraints

## Design
- Architecture decisions
- Data models
- Interfaces

## Implementation Notes
- Key algorithms
- Performance considerations
- Edge cases

## Testing Strategy
- Unit tests
- Integration tests
- Acceptance criteria
`;
  }
}
