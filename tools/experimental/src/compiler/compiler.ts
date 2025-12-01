// Main compiler for Dynamic Context Language
// Transforms Context objects into optimized prompts for different targets

import type { Context, EmitDirectives } from '../types';
import { ContextTransformer, type TransformationResult } from './transformer';

export type CompilationTarget = 'claude' | 'gpt' | 'minimal';

export class ContextCompiler {
  private transformer: ContextTransformer;

  constructor() {
    this.transformer = new ContextTransformer();
  }

  compile(context: Context, target: CompilationTarget = 'claude'): string {
    // Transform context to intermediate representation
    const transformed = this.transformer.transform(context);

    // Apply target-specific formatting
    switch (target) {
      case 'claude':
        return this.formatClaude(transformed, context);
      case 'gpt':
        return this.formatGPT(transformed, context);
      case 'minimal':
        return this.formatMinimal(transformed, context);
      default:
        throw new Error(`Unknown compilation target: ${target}`);
    }
  }

  private formatClaude(result: TransformationResult, _context: Context): string {
    // FORMAT_CLAUDE -> XML-style context tags for better structure
    const sections: string[] = [];

    // Open context tag
    sections.push('<context>');

    // Add context metadata as header comment
    if (result.metadata.type && result.metadata.id) {
      sections.push(`# Context: ${result.metadata.type}/${result.metadata.id}`);
      if (result.metadata.version) {
        sections.push(`# Version: ${result.metadata.version}`);
      }
      sections.push('');
    }

    // Add start section (critical constraints, always constraints)
    if (result.start.length > 0) {
      sections.push('## CRITICAL REQUIREMENTS');
      result.start.forEach((item) => {
        // Format CRITICAL and IMPORTANT keywords
        const formatted = item
          .replace(/^CRITICAL:/, 'CRITICAL:')
          .replace(/^IMPORTANT:/, 'IMPORTANT:');
        sections.push(formatted);
      });
      sections.push('');
    }

    // Add main content
    if (result.main.length > 0) {
      sections.push('## MAIN CONTENT');
      result.main.forEach((item) => {
        // Handle procedures specially
        if (item.startsWith('Procedure:')) {
          sections.push('');
          const lines = item.split('\n');
          lines.forEach((line) => {
            if (line.startsWith('Procedure:')) {
              sections.push(`### ${line}`);
            } else if (
              line.startsWith('Pre-conditions:') ||
              line.startsWith('Steps:') ||
              line.startsWith('Post-conditions:')
            ) {
              sections.push(`**${line}**`);
            } else if (line.match(/^\s+\d+\./)) {
              // Numbered list items
              sections.push(line);
            } else if (line.startsWith('Validation:')) {
              sections.push(`**${line}**`);
            } else {
              sections.push(line);
            }
          });
        } else if (item.startsWith('Triggers:')) {
          sections.push('');
          sections.push('### Triggers');
          const lines = item.split('\n').slice(1); // Skip first line
          lines.forEach((line) => {
            sections.push(line);
          });
        } else if (item.startsWith('Dependencies:')) {
          sections.push('');
          sections.push('### Dependencies');
          const lines = item.split('\n').slice(1); // Skip first line
          lines.forEach((line) => {
            sections.push(line);
          });
        } else if (item.startsWith('THRESHOLD:')) {
          sections.push(`**${item}**`);
        } else {
          sections.push(item);
        }
      });
      sections.push('');
    }

    // Add end section (repeated critical constraints)
    if (result.end.length > 0) {
      sections.push('## REMINDERS');
      result.end.forEach((item) => {
        const formatted = item
          .replace(/^CRITICAL:/, '**CRITICAL:**')
          .replace(/^IMPORTANT:/, '**IMPORTANT:**');
        sections.push(formatted);
      });
    }

    // Handle emit directives for repetition
    const emit = result.metadata.emit as EmitDirectives | undefined;
    if (emit?.repeat) {
      const criticalConstraints = result.start.filter((s) => s.includes('CRITICAL'));
      if (criticalConstraints.length > 0 && emit.repeat > 2) {
        // Insert critical constraints in the middle
        const midPoint = Math.floor(sections.length / 2);
        sections.splice(midPoint, 0, '', '## CRITICAL (REMINDER)', ...criticalConstraints, '');
      }
    }

    // Close context tag
    sections.push('</context>');

    return sections.join('\n').trim();
  }

  private formatGPT(result: TransformationResult, _context: Context): string {
    // FORMAT_GPT -> markdown headers, numbered steps
    const sections: string[] = [];

    // Add context metadata with double ## for main headers
    if (result.metadata.type && result.metadata.id) {
      sections.push(`## Context: ${result.metadata.type}/${result.metadata.id}`);
      if (result.metadata.version) {
        sections.push(`Version: ${result.metadata.version}`);
      }
      sections.push('');
    }

    // Add start section with ### for subsections
    if (result.start.length > 0) {
      sections.push('### Requirements');
      result.start.forEach((item) => {
        const formatted = item.replace(/^CRITICAL: /, '🔴 ').replace(/^IMPORTANT: /, '⚠️ ');
        sections.push(`- ${formatted}`);
      });
      sections.push('');
    }

    // Add main content
    if (result.main.length > 0) {
      result.main.forEach((item) => {
        if (item.startsWith('Procedure:')) {
          const lines = item.split('\n');
          sections.push('');
          lines.forEach((line) => {
            if (line.startsWith('Procedure:')) {
              sections.push(`### ${line}`);
            } else if (line.match(/^\s+\d+\./)) {
              // Convert to markdown numbered list
              const match = line.match(/^\s+(\d+)\.\s+(.*)$/);
              if (match) {
                sections.push(`${match[1]}. ${match[2]}`);
              }
            } else if (
              line.startsWith('Pre-conditions:') ||
              line.startsWith('Steps:') ||
              line.startsWith('Post-conditions:') ||
              line.startsWith('Validation:')
            ) {
              sections.push(`#### ${line}`);
            } else {
              sections.push(line);
            }
          });
        } else if (item.startsWith('Triggers:')) {
          sections.push('');
          sections.push('### Triggers');
          const lines = item.split('\n').slice(1);
          lines.forEach((line) => {
            if (line.trim().startsWith('-')) {
              sections.push(line.trim());
            }
          });
        } else if (item.startsWith('Dependencies:')) {
          sections.push('');
          sections.push('### Dependencies');
          const lines = item.split('\n').slice(1);
          lines.forEach((line) => {
            if (line.trim().startsWith('-')) {
              sections.push(line.trim());
            }
          });
        } else if (item.startsWith('THRESHOLD:')) {
          sections.push(`- ⚠️ ${item}`);
        } else {
          sections.push(`- ${item}`);
        }
      });
      sections.push('');
    }

    // Add end section
    if (result.end.length > 0) {
      sections.push('### Important Reminders');
      result.end.forEach((item) => {
        const formatted = item.replace(/^CRITICAL: /, '🔴 ').replace(/^IMPORTANT: /, '⚠️ ');
        sections.push(`- ${formatted}`);
      });
    }

    return sections.join('\n').trim();
  }

  private formatMinimal(result: TransformationResult, _context: Context): string {
    // FORMAT_MINIMAL -> strip markers, semicolon-separated
    const parts: string[] = [];

    // Combine all sections without markers
    const allItems = [...result.start, ...result.main, ...result.end];

    allItems.forEach((item) => {
      // Strip markers and formatting
      let cleaned = item
        .replace(/^CRITICAL:\s*/, '')
        .replace(/^IMPORTANT:\s*/, '')
        .replace(/^NEVER\s+/, 'never ')
        .replace(/^ALWAYS\s+/, 'always ')
        .replace(/^THRESHOLD:\s*/, 'threshold: ')
        .replace(/^Procedure:\s*/, '')
        .replace(/^Triggers:\s*/, '')
        .replace(/^Dependencies:\s*/, '')
        .replace(/\n\s*-\s*/g, '; ')
        .replace(/\n\s+\d+\.\s+/g, '; ')
        .replace(/Pre-conditions:\s*/g, 'pre: ')
        .replace(/Post-conditions:\s*/g, 'post: ')
        .replace(/Steps:\s*/g, '')
        .replace(/Validation:\s*/g, 'validate: ')
        .replace(/\n/g, '; ');

      // Remove multiple semicolons and clean up
      cleaned = cleaned
        .replace(/;\s*;+/g, ';')
        .replace(/^\s*;\s*/, '')
        .replace(/\s*;\s*$/, '')
        .trim();

      if (cleaned) {
        parts.push(cleaned);
      }
    });

    // Join with semicolons and remove duplicates
    const unique = [...new Set(parts)];
    return unique.join('; ');
  }

  // Helper method to merge parent context (for inheritance)
  mergeWithParent(child: Context, parent: Context): Context {
    const merged: Context = { ...child };

    // Merge constraints (tightening only)
    if (parent['!constraints'] && child['!constraints']) {
      merged['!constraints'] = this.mergeConstraints(parent['!constraints'], child['!constraints']);
    } else if (parent['!constraints']) {
      merged['!constraints'] = parent['!constraints'];
    }

    // Validate no loosening
    this.validateTightening(parent, merged);

    return merged;
  }

  private mergeConstraints(
    parent: Context['!constraints'],
    child: Context['!constraints']
  ): Context['!constraints'] {
    if (!parent || !child) {
      return child || parent;
    }

    const merged: Context['!constraints'] = {};

    // Merge never constraints (union)
    if (parent.never || child.never) {
      const parentNever = parent.never || [];
      const childNever = child.never || [];
      merged.never = [...new Set([...parentNever, ...childNever])];
    }

    // Merge always constraints (union)
    if (parent.always || child.always) {
      const parentAlways = parent.always || [];
      const childAlways = child.always || [];
      merged.always = [...new Set([...parentAlways, ...childAlways])];
    }

    // Merge thresholds (take stricter)
    if (parent.threshold || child.threshold) {
      const locValue =
        parent.threshold?.loc !== undefined && child.threshold?.loc !== undefined
          ? Math.min(parent.threshold.loc, child.threshold.loc)
          : (child.threshold?.loc ?? parent.threshold?.loc);

      if (locValue !== undefined) {
        merged.threshold = { loc: locValue };

        if (parent.threshold?.files !== undefined && child.threshold?.files !== undefined) {
          // Take the smaller (stricter) threshold
          merged.threshold.files = Math.min(parent.threshold.files, child.threshold.files);
        } else if (child.threshold?.files !== undefined || parent.threshold?.files !== undefined) {
          merged.threshold.files = child.threshold?.files ?? parent.threshold?.files;
        }

        // Take child's action if specified, otherwise parent's
        if (child.threshold?.action || parent.threshold?.action) {
          merged.threshold.action = child.threshold?.action ?? parent.threshold?.action;
        }
      }
    }

    return merged;
  }

  private validateTightening(parent: Context, child: Context): void {
    // Check that child doesn't loosen parent's constraints
    if (parent['!constraints']?.threshold?.loc && child['!constraints']?.threshold?.loc) {
      if (child['!constraints'].threshold.loc > parent['!constraints'].threshold.loc) {
        throw new Error(
          `Child cannot loosen parent's LOC threshold: ${child['!constraints'].threshold.loc} > ${parent['!constraints'].threshold.loc}`
        );
      }
    }

    if (parent['!constraints']?.threshold?.files && child['!constraints']?.threshold?.files) {
      if (child['!constraints'].threshold.files > parent['!constraints'].threshold.files) {
        throw new Error(
          `Child cannot loosen parent's files threshold: ${child['!constraints'].threshold.files} > ${parent['!constraints'].threshold.files}`
        );
      }
    }

    // Check precedence if specified
    if (parent['@context'].precedence && child['@context'].precedence) {
      if (child['@context'].precedence > parent['@context'].precedence) {
        throw new Error(
          `Child cannot have lower precedence than parent: ${child['@context'].precedence} > ${parent['@context'].precedence}`
        );
      }
    }
  }
}
