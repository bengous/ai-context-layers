#!/usr/bin/env tsx

import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { basename, dirname, join, relative } from 'node:path';

interface L2Spec {
  number: string;
  title: string;
  path: string;
  category: string;
  status?: string;
}

const L2_ROOT = join(process.cwd(), 'context/L2');
const COLOR = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

async function findL2Files(dir: string): Promise<string[]> {
  const files: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await findL2Files(fullPath)));
    } else if (entry.isFile() && entry.name.match(/^(ADR|L2)-.*\.md$/)) {
      files.push(fullPath);
    }
  }

  return files;
}

async function parseL2Spec(filePath: string): Promise<L2Spec> {
  const relativePath = relative(L2_ROOT, filePath);
  const fileName = basename(filePath);
  const category = dirname(relativePath).split('/')[0] || 'root';

  // Extract L2 spec number from filename (supports both ADR and L2 prefixes)
  const numberMatch = fileName.match(/(ADR|L2)-([0-9X]{4})/); // Support legacy ADR- prefix during migration
  const number = numberMatch ? numberMatch[2] : 'UNKNOWN';

  // Try to extract title and status from file content
  let title = fileName
    .replace(/^ADR-[0-9X]{4}-/, '')
    .replace(/\.md$/, '')
    .replace(/-/g, ' ');
  let status = 'Unknown';

  try {
    const content = await readFile(filePath, 'utf-8');
    const lines = content.split('\n');

    // Extract title from first heading
    const titleLine = lines.find((line) => line.startsWith('#'));
    if (titleLine) {
      title = titleLine.replace(/^#\s*(ADR|L2)-[0-9X]{4}:\s*/, '').replace(/^#\s*/, '');
    }

    // Extract status
    const statusLine = lines.find((line) => line.toLowerCase().includes('## status'));
    if (statusLine) {
      const nextLine = lines[lines.indexOf(statusLine) + 1];
      if (nextLine && !nextLine.startsWith('#')) {
        status = nextLine.trim();
      }
    }
  } catch (_e) {
    // Ignore read errors, use filename-based title
  }

  return {
    number,
    title,
    path: relativePath,
    category,
    status,
  };
}

export async function listADRs() {
  return main();
}

async function main() {
  const args = process.argv.slice(2);
  const jsonOutput = args.includes('--json');
  const checkOnly = args.includes('--check');

  if (!existsSync(L2_ROOT)) {
    process.exit(1);
  }

  // Find all L2 specification files
  const files = await findL2Files(L2_ROOT);
  const specs = await Promise.all(files.map(parseL2Spec));

  // Sort by number (XXXX sorts last)
  specs.sort((a, b) => {
    if (a.number === 'XXXX') {
      return 1;
    }
    if (b.number === 'XXXX') {
      return -1;
    }
    return Number.parseInt(a.number, 10) - Number.parseInt(b.number, 10);
  });

  // Group by category
  const byCategory = specs.reduce(
    (acc, spec) => {
      if (!acc[spec.category]) {
        acc[spec.category] = [];
      }
      acc[spec.category].push(spec);
      return acc;
    },
    {} as Record<string, L2Spec[]>
  );

  // Find issues
  const duplicates = new Map<string, L2Spec[]>();
  const numbers = new Set<string>();
  let maxNumber = 0;

  for (const spec of specs) {
    if (spec.number !== 'XXXX' && spec.number !== 'UNKNOWN') {
      const num = Number.parseInt(spec.number, 10);
      if (num > maxNumber) {
        maxNumber = num;
      }

      if (numbers.has(spec.number)) {
        if (!duplicates.has(spec.number)) {
          duplicates.set(spec.number, []);
        }
        duplicates.get(spec.number)?.push(spec);
      }
      numbers.add(spec.number);
    }
  }

  // Find missing numbers
  const missing: number[] = [];
  for (let i = 1; i <= maxNumber; i++) {
    const padded = i.toString().padStart(4, '0');
    if (!numbers.has(padded)) {
      missing.push(i);
    }
  }

  if (jsonOutput) {
    return;
  }

  if (checkOnly) {
    // Check mode - only report issues
    if (duplicates.size > 0) {
      for (const [_num, dupes] of duplicates) {
        for (const _dupe of dupes) {
        }
      }
    }

    const xxxx = specs.filter((s) => s.number === 'XXXX');
    if (xxxx.length > 0) {
      for (const _spec of xxxx) {
      }
    }

    if (duplicates.size === 0 && xxxx.length === 0) {
    }

    process.exit(duplicates.size > 0 ? 1 : 0);
  }

  // Show issues first
  if (duplicates.size > 0) {
    for (const [_num, _dupes] of duplicates) {
    }
  }

  // Show by category
  const categoryOrder = ['architecture', 'technical', 'workflow', 'app'];
  const sortedCategories = Object.keys(byCategory).sort((a, b) => {
    const aIdx = categoryOrder.indexOf(a);
    const bIdx = categoryOrder.indexOf(b);
    if (aIdx === -1 && bIdx === -1) {
      return a.localeCompare(b);
    }
    if (aIdx === -1) {
      return 1;
    }
    if (bIdx === -1) {
      return -1;
    }
    return aIdx - bIdx;
  });

  for (const category of sortedCategories) {
    const categoryAdrs = byCategory[category];

    for (const spec of categoryAdrs) {
      const _statusColor =
        spec.status === 'Accepted'
          ? COLOR.green
          : spec.status === 'Superseded'
            ? COLOR.yellow
            : COLOR.dim;
      const _numberColor =
        spec.number === 'XXXX'
          ? COLOR.yellow
          : duplicates.has(spec.number)
            ? COLOR.red
            : COLOR.cyan;
    }
  }

  if (duplicates.size > 0) {
    const _dupeNumbers = Array.from(duplicates.keys())
      .map((n) => `L2-${n}`)
      .join(', ');
  }

  if (missing.length > 0 && missing.length <= 10) {
  } else if (missing.length > 10) {
  }

  if (duplicates.size > 0) {
  }

  const xxxx = specs.filter((s) => s.number === 'XXXX');
  if (xxxx.length > 0) {
  }
}

// Only run main if this is the main module
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    const message = err instanceof Error ? (err.stack ?? err.message) : String(err);
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}
