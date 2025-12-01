#!/usr/bin/env node
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { exit } from 'node:process';
import { Command } from 'commander';
import prompts from 'prompts';
// import fg from 'fast-glob';
import YAML from 'yaml';

import { getRepoRootSync, listAllAiMdFiles, readFileSafe } from '../../utils/filesystem.js';
import { ensureClaudeSymlink, ensureSiblingClaudeSymlink } from '../../utils/symlinks.js';
import { includeOnlyBodyForDomain, ruleFrontMatter } from '../core/rules-emitter.js';
import { listAllDomainEntries } from '../parsers/discover-domains.js';
import {
  computeShadowing,
  extractDescription,
  extractDomainDocMeta,
  extractYamlListInComment,
  validateGlobs,
} from '../parsers/parse-domain.js';
import { parseGuardrailsFromRootAI } from '../parsers/parse-guardrails.js';
import type { GeneratorOptions } from '../types.js';
import { runCheck } from './check.js';
import { runPrune } from './prune.js';

export async function executeGenerate({
  mode,
  check,
  prune,
  scaffold,
  domainFilters,
  bulk,
  dryRun,
  force,
  generateRules,
  symlinkBulk,
  cursorRulesCore,
  changedOnly,
  doctor,
}: GeneratorOptions) {
  const resolvedMode = mode || 'symlink';
  const repoRoot = getRepoRootSync();
  const rulesDir = path.join(repoRoot, '.cursor', 'rules');
  await fs.mkdir(rulesDir, { recursive: true });

  const rootAiPath = path.join(repoRoot, '.ai', 'context', 'L0.md');
  const rootAi = await readFileSafe(rootAiPath);
  try {
    parseGuardrailsFromRootAI(rootAi);
  } catch (_err: unknown) {
    if (check || doctor) {
      exit(2);
    }
  }

  const allDomainEntries = await listAllDomainEntries(repoRoot);
  const filters: string[] = Array.isArray(domainFilters)
    ? domainFilters.flatMap((d: string) =>
        String(d)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    : [];
  const domainEntries =
    bulk || filters.length === 0
      ? allDomainEntries
      : allDomainEntries.filter((entry) => {
          const leaf = entry.rel.split('/').pop() as string;
          return (filters as string[]).some(
            (f: string) => f === entry.ruleKey || f === entry.rel || f === leaf
          );
        });

  const domainToGlobs: Record<string, string[]> = {};
  const domainDescriptions: Record<string, string> = {};
  for (const entry of domainEntries) {
    const contents = await readFileSafe(entry.path);
    const meta = extractDomainDocMeta(contents);
    domainToGlobs[entry.ruleKey] = meta.globs;
    domainDescriptions[entry.ruleKey] = meta.description;
  }

  const globErrors: string[] = [];
  for (const [name, globs] of Object.entries(domainToGlobs)) {
    for (const err of validateGlobs(globs)) {
      globErrors.push(`[${name}] ${err}`);
    }
  }
  if (globErrors.length) {
    const _message = `[ai/generate] Invalid globs detected:\n${globErrors.join('\n')}`;
    if (force) {
    } else {
      exit(2);
    }
  }

  const _shadowed = computeShadowing(domainToGlobs);

  if (doctor) {
    // Doctor mode: report issues; no auto-fix
    const doctorErrors: string[] = [];
    // Already validated guardrails above on error path when check/doctor
    // Validate descriptions and globs again to report under doctor prefix
    for (const entry of domainEntries) {
      const contents = await readFileSafe(entry.path);
      const hasDesc = Boolean(extractDescription(contents));
      if (!hasDesc) {
        doctorErrors.push(
          `[L1] .ai/context/L1/${entry.rel}/AI.md missing single-line description (<!-- description: ... --> or Purpose:)`
        );
      }
      const globs = extractYamlListInComment(contents, 'globs');
      if (!globs || globs.length === 0) {
        doctorErrors.push(
          `[L1] .ai/context/L1/${entry.rel}/AI.md missing or empty <!-- globs: ... -->`
        );
      }
    }
    if (doctorErrors.length) {
      exit(2);
    } else {
      return;
    }
  }

  const expected = new Map<string, string>();
  if (generateRules !== false) {
    for (const entry of domainEntries) {
      const globs = domainToGlobs[entry.ruleKey];
      const desc = domainDescriptions[entry.ruleKey] || `Domain ${entry.ruleKey}`;
      const fm = ruleFrontMatter(globs, desc);
      const includeBody = includeOnlyBodyForDomain(entry.rel);
      const content = `${fm}\n${includeBody}`;
      const outPath = path.join(rulesDir, `domains-${entry.ruleKey}.rule.mdc`);
      expected.set(outPath, content);
    }
  }

  if (scaffold) {
    const names = (filters.length ? filters : []).filter(Boolean);
    if (names.length === 0) {
      exit(4);
    }
    for (const name of names) {
      const destDir = path.join(repoRoot, '.ai', 'context', 'L1', name);
      const destFile = path.join(destDir, 'AI.md');
      const exists = await fs
        .stat(destFile)
        .then(() => true)
        .catch(() => false);
      if (exists && !force) {
        continue;
      }
      if (!dryRun) {
        await fs.mkdir(destDir, { recursive: true });
        const templatePath = path.join(repoRoot, '.ai', 'domains', 'TEMPLATE.md');
        let tpl = await readFileSafe(templatePath);
        tpl = tpl.replaceAll('{{domain}}', name);
        await fs.writeFile(destFile, tpl, 'utf8');
      }
    }
  }

  if (symlinkBulk) {
    const aiFiles = await listAllAiMdFiles(repoRoot);
    for (const aiFile of aiFiles) {
      const dir = path.dirname(aiFile);
      await ensureSiblingClaudeSymlink(dir, { force, dryRun });
    }
  }

  if (cursorRulesCore) {
    // Preserve behavior of writing core rules only when requested; content emitted by dedicated module was simplified
    const core00 =
      '---\n' +
      YAML.stringify(
        {
          description: 'Use /.ai/context/L0.md as the source of truth for this project',
          globs: ['**/*'],
          alwaysApply: true,
        },
        { lineWidth: 0 }
      ) +
      '---\n\nUse `/.ai/context/L0.md` as the canonical guidelines for this repo.\n- Apply its Non‑negotiables, How‑to, and Reference.\n- Respect NEVER constraints. If any instruction conflicts with `/.ai/context/L0.md` or ADRs, stop and ask.\n- Pause and propose architecture if change exceeds thresholds in `/.ai/context/L0.md` (> 200 LOC or > 6 files), using judgment.\n- Product context: see `docs/product/aim.md`.\n';
    const coreE2E =
      '---\n' +
      YAML.stringify(
        {
          description: 'E2E testing patterns, timeouts, factories, and upload rules',
          globs: ['tests/e2e/**'],
          alwaysApply: false,
        },
        { lineWidth: 0 }
      ) +
      '---\n\nRefer to `@.ai/context/L1/testing/e2e/AI.md` for POM usage, timeouts, error handling, and factories.\n- Use test factories for file uploads; ensure unique test data to avoid collisions.\n- Prefer data-testid/roles selectors and put waits inside page methods.\n';
    const write = async (rel: string, content: string) => {
      const full = path.join(rulesDir, rel);
      const exists = await fs
        .stat(full)
        .then(() => true)
        .catch(() => false);
      if (!exists || force) {
        if (!dryRun) {
          await fs.writeFile(full, content, 'utf8');
        }
      } else {
      }
    };
    await write('00-ai-guidelines.rule.mdc', core00);
    await write('tests-e2e.rule.mdc', coreE2E);
  }

  const sizeWarnings: string[] = [];
  const drift: string[] = [];
  if (generateRules !== false) {
    if (check) {
      const res = await runCheck(expected, repoRoot);
      drift.push(...res.drift);
      sizeWarnings.push(...res.sizeWarnings);
    } else {
      for (const [filePath, content] of expected.entries()) {
        const current = await readFileSafe(filePath);
        const isUnchanged = current.trim() === content.trim();
        if (changedOnly && isUnchanged) {
          continue;
        }
        if (!dryRun) {
          await fs.writeFile(filePath, content, 'utf8');
        }
        if (Buffer.byteLength(content, 'utf8') > 1024) {
          sizeWarnings.push(path.relative(repoRoot, filePath));
        }
      }
    }
  }

  if (prune && generateRules !== false) {
    const keep = new Set(Array.from(expected.keys()).map((p) => path.relative(repoRoot, p)));
    await runPrune(repoRoot, keep, { dryRun });
  }

  if (resolvedMode === 'symlink') {
    if (!dryRun) {
      await ensureClaudeSymlink(repoRoot);
    }
  } else if (resolvedMode === 'imports') {
    const domainNames = domainEntries.map((d) => d.rel);
    const imports = [
      '@.ai/context/L0.md',
      ...domainNames.map((d) => `@.ai/context/L1/${d}/AI.md`),
    ].join(os.EOL);
    if (!dryRun) {
      await fs.writeFile(path.join(repoRoot, 'CLAUDE.md'), imports, 'utf8').catch((_err) => {});
    }
  }

  if (sizeWarnings.length) {
  }

  if (check) {
    if (drift.length) {
      const _msg = `[ai/generate] Drift detected in: ${drift.join(', ')}`;
      if (force) {
      } else {
        exit(3);
      }
    }
  } else if (generateRules !== false) {
    const _summaryText = dryRun ? 'Planned' : 'Wrote';
  } else {
  }
}

async function runCli() {
  const program = new Command();
  program
    .name('ai/generate')
    .description(
      'Generate .cursor L1 context rules from docs.\n\nModes:\n  - symlink: create CLAUDE.md → context/L0.md symlink so tools read the canonical L0.md.\n  - imports: write CLAUDE.md with @.ai/context/L0.md and @.ai/context/L1/* includes (no symlink).'
    )
    .option('--mode <mode>', 'symlink | imports', 'symlink')
    .option('--check', 'only check for drift and invalid globs', false)
    .option('--prune', 'remove orphaned generated rule files', false)
    .option('--scaffold', 'scaffold a new domain with --domain', false)
    .option(
      '--domain <name...>',
      'filter to one or more domains (ruleKey, rel path, or leaf). Accepts comma-separated list'
    )
    .option('--bulk', 'operate on all domains (ignores --domain filters)', false)
    .option('--symlink-bulk', 'ensure sibling CLAUDE.md → ./AI.md next to every AI.md', false)
    .option('--cursor-rules-core', 'write core project rules (00-ai-guidelines, tests-e2e)', false)
    .option('--dry-run', 'simulate actions; do not write, delete, or modify files', false)
    .option(
      '--no-changed-only',
      'write even if generated content is identical (default is to skip unchanged)'
    )
    .option('--force', 'proceed despite validation or drift; overwrite on scaffold', false)
    .option('--no-rules', 'skip generating .cursor/rules files')
    .option('--non-interactive', 'force non-interactive mode even with no args', false)
    .option('--doctor', 'run doctor mode (no auto-fix)', false);

  program.parse(process.argv);
  const opts = program.opts<{
    mode?: string;
    check?: boolean;
    prune?: boolean;
    scaffold?: boolean;
    domain?: string[] | string;
    bulk?: boolean;
    symlinkBulk?: boolean;
    cursorRulesCore?: boolean;
    dryRun?: boolean;
    changedOnly?: boolean;
    force?: boolean;
    rules?: boolean;
    nonInteractive?: boolean;
    doctor?: boolean;
  }>();

  const invokedWithArgs = process.argv.length > 2;
  const forceNonInteractive = Boolean(opts.nonInteractive);
  const shouldRunInteractive = !forceNonInteractive && !invokedWithArgs;

  let options: {
    mode?: string;
    check?: boolean;
    prune?: boolean;
    scaffold?: boolean;
    domainFilters?: string[];
    bulk?: boolean;
    symlinkBulk?: boolean;
    cursorRulesCore?: boolean;
    dryRun?: boolean;
    force?: boolean;
    changedOnly?: boolean;
    generateRules?: boolean;
    doctor?: boolean;
  } = {
    mode: opts.mode,
    check: Boolean(opts.check),
    prune: Boolean(opts.prune),
    scaffold: Boolean(opts.scaffold),
    domainFilters: Array.isArray(opts.domain) ? opts.domain : opts.domain ? [opts.domain] : [],
    bulk: Boolean(opts.bulk),
    symlinkBulk: Boolean(opts.symlinkBulk),
    cursorRulesCore: Boolean(opts.cursorRulesCore),
    dryRun: Boolean(opts.dryRun),
    force: Boolean(opts.force),
    changedOnly: opts.changedOnly !== false,
    generateRules: opts.rules !== false,
    doctor: Boolean(opts.doctor),
  };

  if (shouldRunInteractive) {
    const repoRoot = getRepoRootSync();
    const allDomainEntries = await listAllDomainEntries(repoRoot);
    const domainChoices = allDomainEntries.map((e) => ({
      title: `${e.ruleKey}  (${e.rel})`,
      value: e,
    }));

    type PromptAnswer = {
      mode?: string;
      selectedDomains?: Array<{ ruleKey: string; rel: string }>;
      check?: boolean;
      dryRun?: boolean;
      changedOnly?: boolean;
      prune?: boolean;
      scaffold?: boolean;
      domainForScaffold?: string;
      force?: boolean;
      confirm: boolean;
    };

    const answers = (await prompts(
      [
        {
          type: 'select',
          name: 'mode',
          message: 'Mode for CLAUDE.md handling',
          hint: 'Choose symlink when possible. Choose imports only if symlinks are blocked in your environment.',
          choices: [
            {
              title: 'symlink (recommended)',
              description:
                'Create CLAUDE.md → AI.md symlink so tools read the canonical AI.md directly',
              value: 'symlink',
            },
            {
              title: 'imports (fallback)',
              description: 'Write CLAUDE.md with @AI.md and @.ai/L1/* includes (no symlink)',
              value: 'imports',
            },
          ],
          initial: 0,
        },
        {
          type: 'multiselect',
          name: 'selectedDomains',
          message: 'Select domains to operate on',
          hint: 'Space to toggle, Enter to confirm. Leave empty for “all domains”.',
          choices: domainChoices,
          min: 0,
        },
        {
          type: 'toggle',
          name: 'check',
          message: 'Run in check mode (no writes, fail on drift)?',
          hint: 'Detects drift without writing files. Exits non‑zero on differences unless --force.',
          initial: false,
          active: 'yes',
          inactive: 'no',
        },
        {
          type: 'toggle',
          name: 'dryRun',
          message: 'Simulate actions (dry run)?',
          hint: 'Print what would change without modifying files or symlinks.',
          initial: false,
          active: 'yes',
          inactive: 'no',
        },
        {
          type: 'toggle',
          name: 'changedOnly',
          message: 'Only update files when content changes? (recommended)',
          hint: 'Skips rewriting .mdc files if the generated content is identical to what exists.',
          initial: true,
          active: 'yes',
          inactive: 'no',
        },
        {
          type: 'toggle',
          name: 'prune',
          message: 'Prune orphaned generated rule files?',
          hint: 'Remove .cursor/rules files that no longer correspond to any domain doc.',
          initial: false,
          active: 'yes',
          inactive: 'no',
        },
        {
          type: 'toggle',
          name: 'scaffold',
          message: 'Scaffold a new domain from template?',
          hint: 'Creates .ai/L1/<name>/AI.md from the template.',
          initial: false,
          active: 'yes',
          inactive: 'no',
        },
        {
          type: (_prev: unknown, values: { scaffold?: boolean }) =>
            values.scaffold ? 'text' : null,
          name: 'domainForScaffold',
          message: 'Enter the new domain name for scaffolding (e.g., frontend, payments/ui):',
          validate: (val: string) =>
            val && val.trim().length > 0 ? true : 'Domain name is required for scaffolding',
        },
        {
          type: 'toggle',
          name: 'force',
          message: 'Force mode (ignore validation/drift, overwrite scaffolds)?',
          hint: 'Continue past invalid globs or drift; overwrite existing files during scaffold.',
          initial: false,
          active: 'yes',
          inactive: 'no',
        },
        {
          type: 'confirm',
          name: 'confirm',
          message: (
            _prev: unknown,
            values: {
              selectedDomains?: Array<{ ruleKey: string }>;
              mode?: string;
              check?: boolean;
              dryRun?: boolean;
              changedOnly?: boolean;
              prune?: boolean;
              scaffold?: boolean;
              domainForScaffold?: string;
              force?: boolean;
            }
          ) => {
            const selected =
              (values.selectedDomains || []).map((d) => d.ruleKey).join(', ') || 'ALL domains';
            return `Proceed with:\n- mode: ${values.mode}\n- domains: ${selected}\n- check: ${values.check}\n- dryRun: ${values.dryRun}\n- changedOnly: ${values.changedOnly}\n- prune: ${values.prune}\n- scaffold: ${values.scaffold ? `yes (${values.domainForScaffold || ''})` : 'no'}\n- force: ${values.force}\nContinue?`;
          },
          initial: true,
        },
      ],
      {
        onCancel: () => {
          exit(0);
        },
      }
    )) as PromptAnswer;

    if (!answers.confirm) {
      exit(0);
    }

    options = {
      mode: answers.mode || 'symlink',
      check: Boolean(answers.check),
      dryRun: Boolean(answers.dryRun),
      prune: Boolean(answers.prune),
      scaffold: Boolean(answers.scaffold),
      domainFilters: answers.scaffold
        ? ([String(answers.domainForScaffold || '').trim()].filter(Boolean) as string[])
        : (answers.selectedDomains || []).map((d) => d.ruleKey),
      bulk: !answers.scaffold && (!answers.selectedDomains || answers.selectedDomains.length === 0),
      force: Boolean(answers.force),
      generateRules: true,
      symlinkBulk: false,
      cursorRulesCore: false,
      changedOnly: answers.changedOnly !== false,
    };
  }

  await executeGenerate(options);
}

// Only run CLI if this is the main module
if (import.meta.url === `file://${process.argv[1]}`) {
  runCli().catch((_err: unknown) => {
    exit(1);
  });
}
