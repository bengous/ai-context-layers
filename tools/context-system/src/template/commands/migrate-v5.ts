#!/usr/bin/env node
process.exit(1);

import fs from 'node:fs/promises';
import { Command } from 'commander';
import fg from 'fast-glob';
import prompts from 'prompts';
import YAML from 'yaml';
import {
  extractDescription,
  extractFrontmatter,
  extractYamlListInComment,
} from '../parsers/parse-domain.js';

interface MigrationOptions {
  file?: string;
  all?: boolean;
  dryRun?: boolean;
  force?: boolean;
}

/**
 * Extract domain from file path
 */
function extractDomainFromPath(filePath: string): string {
  const parts = filePath.split('/');
  // Find L1 index and get next part
  const l1Index = parts.indexOf('L1');
  if (l1Index >= 0 && l1Index < parts.length - 1) {
    return parts[l1Index + 2] || parts[l1Index + 1];
  }
  return 'unknown';
}

/**
 * Determine load condition based on domain
 * Customize these lists for your project's domains
 */
function determineLoadCondition(domain: string): 'AUTO' | 'DEFER' | 'STOP' {
  // Critical domains - always load
  if (['auth', 'testing', 'api'].includes(domain)) {
    return 'AUTO';
  }
  // Architecture domains - load only when explicitly requested
  if (['architecture', 'patterns'].includes(domain)) {
    return 'STOP';
  }
  return 'DEFER';
}

/**
 * Generate tags based on domain and description
 * Customize tag mappings for your project's domains
 */
function domainToTags(domain: string, _description: string): string[] {
  const tags: string[] = [domain];

  // Common domain tag mappings - customize for your project
  const tagMappings: Record<string, string[]> = {
    auth: ['security', 'critical'],
    testing: ['quality', 'validation'],
    api: ['endpoints', 'backend'],
    database: ['data', 'schema'],
    frontend: ['application', 'ui'],
    infrastructure: ['devops', 'deployment'],
  };

  if (tagMappings[domain]) {
    tags.push(...tagMappings[domain]);
  }

  return tags;
}

/**
 * Parse old format content and extract structured sections
 */
function parseOldFormat(contents: string) {
  // Extract metadata
  const description = extractDescription(contents);
  const globs = extractYamlListInComment(contents, 'globs');

  // Extract sections
  const neverMatch = contents.match(/## Never do\n+([\s\S]*?)(?=\n##|$)/);
  const alwaysMatch = contents.match(/## Always do\n+([\s\S]*?)(?=\n##|$)/);
  const howToMatch = contents.match(/## How[‑-]to\n+([\s\S]*?)(?=\n##|$)/);
  const playbooksMatch = contents.match(/## Playbooks.*?\n+([\s\S]*?)(?=\n##|$)/);
  const referenceMatch = contents.match(/## Reference\n+([\s\S]*?)(?=\n##|$)/);
  const adrsMatch = contents.match(/## Relevant ADRs\n+([\s\S]*?)(?=\n##|$)/);

  return {
    description,
    globs,
    neverRules: neverMatch ? neverMatch[1].trim() : '',
    alwaysRules: alwaysMatch ? alwaysMatch[1].trim() : '',
    howTo: howToMatch ? howToMatch[1].trim() : '',
    playbooks: playbooksMatch ? playbooksMatch[1].trim() : '',
    reference: referenceMatch ? referenceMatch[1].trim() : '',
    adrs: adrsMatch ? adrsMatch[1].trim() : '',
  };
}

/**
 * Convert constraint line to V5 format with arrow notation
 */
function formatConstraint(line: string, type: 'NEVER' | 'ALWAYS'): string {
  // Remove leading dash and "Never " or "Always "
  const rule = line.replace(/^-\s*/, '').replace(/^(Never|Always)\s+/i, '');

  // Try to extract a brief ID and explanation
  // Look for patterns like "widen roles/permissions" or "client-side checks"
  let id = '';
  let explanation = rule;

  // Common patterns to extract ID
  if (rule.includes('without')) {
    const parts = rule.split('without');
    id = parts[0].trim().toLowerCase().replace(/\s+/g, '-').substring(0, 20);
    explanation = rule;
  } else if (rule.includes('for ')) {
    const parts = rule.split('for ');
    id = parts[0].trim().toLowerCase().replace(/\s+/g, '-').substring(0, 20);
    explanation = rule;
  } else if (rule.includes(';')) {
    const parts = rule.split(';');
    id = parts[0].trim().toLowerCase().replace(/\s+/g, '-').substring(0, 20);
    explanation = rule;
  } else {
    // Create ID from first few words
    const words = rule.split(/\s+/);
    id = words
      .slice(0, 2)
      .join('-')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '');
    explanation = rule;
  }

  // Clean up ID
  id = id.replace(/[;:,]/g, '').substring(0, 20);

  return `!${type}: ${id} → ${explanation}`;
}

/**
 * Extract patterns from content
 */
function extractPatterns(howTo: string, playbooks: string, description: string): string[] {
  const patterns: string[] = [];

  // Look for common frameworks and patterns
  const content = `${howTo} ${playbooks} ${description}`;

  if (content.includes('BetterAuth')) {
    patterns.push('@USE: BetterAuth → for authentication and authorization');
  }
  if (content.includes('protectedProcedure')) {
    patterns.push('@USE: protectedProcedure → tRPC procedures requiring authentication');
  }
  if (content.includes('Drizzle')) {
    patterns.push('@USE: Drizzle → ORM for type-safe database queries');
  }
  if (content.includes('server-side') || content.includes('server side')) {
    patterns.push('@CRITICAL: server-validation → all validation must be server-side');
  }
  if (content.includes('Playwright')) {
    patterns.push('@USE: Playwright → for E2E testing');
  }
  if (content.includes('Vitest')) {
    patterns.push('@USE: Vitest → for unit and integration testing');
  }

  return patterns;
}

/**
 * Extract actual L2 references from ADRs section
 */
function extractL2References(adrs: string, domain: string): string[] {
  const l2Refs: string[] = [];

  if (adrs) {
    // Extract all ADR references
    const adrMatches = adrs.matchAll(/ADR[‑-](\d+)[^:]*:\s*([^—\n]+)[—\s]*([^\n]+)?/g);
    for (const match of adrMatches) {
      const adrNum = match[1];
      const title = match[2].trim();
      const pathMatch = match[3]?.match(/([./\w-]+\.md)/);
      if (pathMatch) {
        l2Refs.push(`- ${pathMatch[1]}`);
      } else {
        // Try to construct path from domain and title
        const cleanTitle = title
          .toLowerCase()
          .replace(/\s+/g, '-')
          .replace(/[^a-z0-9-]/g, '');
        l2Refs.push(
          `- .ai/L2/app/${domain}/ADR-${adrNum.padStart(4, '0')}-${cleanTitle}.md`
        );
      }
    }
  }

  return l2Refs;
}

/**
 * Format playbooks section
 */
function formatPlaybooks(playbooks: string): string {
  if (!playbooks) {
    return '';
  }

  const lines = playbooks.split('\n').filter((l) => l.trim());
  const formatted: string[] = [];

  for (const line of lines) {
    if (line.startsWith('-')) {
      // Extract scenario and description
      const content = line.replace(/^-\s*/, '');

      // Look for patterns like "tRPC enforcement:" or "RSC:"
      if (content.includes(':')) {
        const [scenario, description] = content.split(':').map((s) => s.trim());
        formatted.push(`- **${scenario}**: ${description}`);
      } else {
        formatted.push(`- ${content}`);
      }
    }
  }

  return formatted.join('\n');
}

/**
 * Convert old format to V5 format
 */
function convertToV5(filePath: string, contents: string): string {
  // Check if already V5
  if (extractFrontmatter(contents)) {
    return contents; // Already migrated
  }

  const domain = extractDomainFromPath(filePath);
  const parsed = parseOldFormat(contents);
  const tags = domainToTags(domain, parsed.description);
  const load = determineLoadCondition(domain);

  // Build frontmatter
  const frontmatter = {
    tags,
    globs: parsed.globs,
    load,
  };

  // Build constraints from Never/Always sections
  const constraints: string[] = [];

  if (parsed.neverRules) {
    const neverLines = parsed.neverRules.split('\n').filter((l) => l.startsWith('-'));
    neverLines.forEach((line) => {
      constraints.push(formatConstraint(line, 'NEVER'));
    });
  }

  if (parsed.alwaysRules) {
    const alwaysLines = parsed.alwaysRules.split('\n').filter((l) => l.startsWith('-'));
    alwaysLines.forEach((line) => {
      constraints.push(formatConstraint(line, 'ALWAYS'));
    });
  }

  // Build patterns
  const patterns = extractPatterns(parsed.howTo, parsed.playbooks, parsed.description);

  // Build L2 references
  const l2Refs = extractL2References(parsed.adrs, domain);

  // Format playbooks
  const playbooks = formatPlaybooks(parsed.playbooks);

  // Build V5 content
  let v5Content = `---\n${YAML.stringify(frontmatter).trim()}\n---\n\n`;

  if (constraints.length > 0) {
    v5Content += '## Constraints\n\n';
    v5Content += `${constraints.join('\n')}\n\n`;
  }

  if (patterns.length > 0) {
    v5Content += '## Patterns\n\n';
    v5Content += `${patterns.join('\n')}\n\n`;
  }

  if (playbooks) {
    v5Content += '## Playbooks\n\n';
    v5Content += `${playbooks}\n\n`;
  }

  if (l2Refs.length > 0) {
    v5Content += '## L2\n\n';
    v5Content += `${l2Refs.join('\n')}\n`;
  }

  return v5Content;
}

async function migrateFile(filePath: string, options: MigrationOptions) {
  const contents = await fs.readFile(filePath, 'utf8');

  // Check if already V5
  if (extractFrontmatter(contents) && !options.force) {
    return;
  }

  const v5Content = convertToV5(filePath, contents);

  if (options.dryRun) {
  } else {
    // Backup original
    await fs.writeFile(`${filePath}.bak`, contents);
    // Write V5 format
    await fs.writeFile(filePath, v5Content);
  }
}

export async function runMigrate() {
  return main();
}

async function main() {
  const program = new Command();

  program
    .name('ai:migrate')
    .description('Migrate L1 context files to V5 format')
    .option('-f, --file <path>', 'Migrate a specific L1 file')
    .option('-a, --all', 'Migrate all L1 files')
    .option('-d, --dry-run', 'Show what would be migrated without changing files')
    .option('--force', 'Force migration even if already V5')
    .parse(process.argv);

  const options = program.opts() as MigrationOptions;

  if (!options.file && !options.all) {
    // Interactive mode
    const response = await prompts({
      type: 'select',
      name: 'mode',
      message: 'What would you like to migrate?',
      choices: [
        { title: 'Single file', value: 'single' },
        { title: 'All L1 files', value: 'all' },
        { title: 'Exit', value: 'exit' },
      ],
    });

    if (response.mode === 'exit') {
      return;
    }

    if (response.mode === 'single') {
      const files = await fg('.ai/L1/**/AI.md', { onlyFiles: true });
      const fileResponse = await prompts({
        type: 'select',
        name: 'file',
        message: 'Select file to migrate:',
        choices: files.map((f) => ({ title: f, value: f })),
      });

      if (fileResponse.file) {
        await migrateFile(fileResponse.file, options);
      }
    } else {
      options.all = true;
    }
  }

  if (options.file) {
    await migrateFile(options.file, options);
  } else if (options.all) {
    const files = await fg('.ai/L1/**/AI.md', { onlyFiles: true });

    for (const file of files) {
      await migrateFile(file, options);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((_err) => {
    process.exit(1);
  });
}
