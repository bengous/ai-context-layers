// Tests for Dynamic Context Language Compiler - Phase 3

import { beforeEach, describe, expect, it } from 'vitest';
import { ContextCompiler, compile } from '../src/compiler';
import type { Context } from '../src/types';

describe('ContextCompiler', () => {
  let compiler: ContextCompiler;

  beforeEach(() => {
    compiler = new ContextCompiler();
  });

  describe('Constraint Compilation', () => {
    it('should compile NEVER constraints at START and END with CRITICAL marker', () => {
      const context: Context = {
        '@context': { type: 'root', id: 'test' },
        '!constraints': {
          never: ['use var', 'commit secrets', 'ignore tests'],
        },
      };

      const result = compiler.compile(context, 'claude');

      // Should appear at start
      expect(result).toContain('## CRITICAL REQUIREMENTS');
      expect(result).toContain('CRITICAL: NEVER use var, commit secrets, ignore tests');

      // Should also appear at end
      expect(result).toContain('## REMINDERS');
      expect(result).toMatch(/CRITICAL:.*NEVER use var, commit secrets, ignore tests/);
    });

    it('should compile ALWAYS constraints at START with IMPORTANT marker', () => {
      const context: Context = {
        '@context': { type: 'domain', id: 'test' },
        '!constraints': {
          always: ['use TypeScript', 'write tests', 'validate input'],
        },
      };

      const result = compiler.compile(context, 'claude');

      expect(result).toContain('IMPORTANT: ALWAYS use TypeScript, write tests, validate input');
      expect(result.indexOf('IMPORTANT: ALWAYS')).toBeLessThan(result.indexOf('## MAIN CONTENT'));
    });

    it('should compile THRESHOLD constraints with abort conditions', () => {
      const context: Context = {
        '@context': { type: 'feature', id: 'test' },
        '!constraints': {
          threshold: {
            loc: 500,
            files: 10,
            action: 'abort',
          },
        },
      };

      const result = compiler.compile(context, 'claude');

      expect(result).toContain('THRESHOLD: LOC must not exceed 500');
      expect(result).toContain('THRESHOLD: Files must not exceed 10');
      expect(result).toContain('THRESHOLD ACTION: ABORT if thresholds exceeded');
    });
  });

  describe('Procedure Compilation', () => {
    it('should flatten and enumerate procedure steps', () => {
      const context: Context = {
        '@context': { type: 'domain', id: 'test' },
        '~procedures': {
          deploy: {
            pre: ['check tests pass', 'verify environment'],
            steps: ['build project', 'run migrations', 'deploy to server'],
            post: ['verify deployment', 'monitor logs'],
            validate: ['all endpoints respond', 'no errors in logs'],
          },
        },
      };

      const result = compiler.compile(context, 'claude');

      expect(result).toContain('### Procedure: deploy');
      expect(result).toContain('**Pre-conditions:**');
      expect(result).toContain('1. check tests pass');
      expect(result).toContain('2. verify environment');
      expect(result).toContain('**Steps:**');
      expect(result).toContain('1. build project');
      expect(result).toContain('2. run migrations');
      expect(result).toContain('3. deploy to server');
      expect(result).toContain('**Post-conditions:**');
      expect(result).toContain('**Validation: all endpoints respond, no errors in logs**');
    });

    it('should handle procedures with object steps', () => {
      const context: Context = {
        '@context': { type: 'feature', id: 'test' },
        '~procedures': {
          setup: {
            steps: {
              first: 'install dependencies',
              second: 'configure environment',
              third: 'run initial setup',
            },
          },
        },
      };

      const result = compiler.compile(context, 'claude');

      expect(result).toContain('1. first: install dependencies');
      expect(result).toContain('2. second: configure environment');
      expect(result).toContain('3. third: run initial setup');
    });
  });

  describe('Trigger Compilation', () => {
    it('should compile path triggers', () => {
      const context: Context = {
        '@context': { type: 'feature', id: 'test' },
        '&triggers': {
          paths: {
            include: ['*.tsx', '*.ts'],
            exclude: ['*.test.ts', '*.spec.ts'],
          },
        },
      };

      const result = compiler.compile(context, 'claude');

      expect(result).toContain('### Triggers');
      expect(result).toContain('Path includes: *.tsx, *.ts');
      expect(result).toContain('Path excludes: *.test.ts, *.spec.ts');
    });

    it('should compile keyword triggers with strong and weak priorities', () => {
      const context: Context = {
        '@context': { type: 'domain', id: 'test' },
        '&triggers': {
          keywords: {
            strong: ['security', 'authentication'],
            weak: ['performance', 'optimization'],
          },
        },
      };

      const result = compiler.compile(context, 'claude');

      expect(result).toContain('Strong keywords (priority 1): security, authentication');
      expect(result).toContain('Weak keywords (priority 3): performance, optimization');
    });

    it('should compile import triggers', () => {
      const context: Context = {
        '@context': { type: 'feature', id: 'test' },
        '&triggers': {
          imports: {
            packages: ['react', 'next'],
            local: ['./utils', './hooks'],
          },
        },
      };

      const result = compiler.compile(context, 'claude');

      expect(result).toContain('Package imports: react, next');
      expect(result).toContain('Local imports: ./utils, ./hooks');
    });
  });

  describe('Inheritance Merging', () => {
    it('should merge parent and child constraints (tightening only)', () => {
      const parent: Context = {
        '@context': { type: 'root', id: 'parent', precedence: 100 },
        '!constraints': {
          never: ['use eval'],
          threshold: { loc: 1000 },
        },
      };

      const child: Context = {
        '@context': { type: 'domain', id: 'child', precedence: 50 },
        '^inherit': 'parent',
        '!constraints': {
          never: ['use any'],
          threshold: { loc: 500 }, // Tighter than parent
        },
      };

      const merged = compiler.mergeWithParent(child, parent);

      expect(merged['!constraints']?.never).toContain('use eval');
      expect(merged['!constraints']?.never).toContain('use any');
      expect(merged['!constraints']?.threshold?.loc).toBe(500); // Tighter value
    });

    it('should reject loosening of parent constraints', () => {
      const parent: Context = {
        '@context': { type: 'root', id: 'parent' },
        '!constraints': {
          threshold: { loc: 500 },
        },
      };

      const child: Context = {
        '@context': { type: 'domain', id: 'child' },
        '!constraints': {
          threshold: { loc: 1000 }, // Trying to loosen
        },
      };

      expect(() => compiler.mergeWithParent(child, parent)).toThrow(
        /cannot loosen parent's LOC threshold/
      );
    });
  });

  describe('Output Format: Claude', () => {
    it('should format output with uppercase keywords and numbered lists', () => {
      const context: Context = {
        '@context': { type: 'domain', id: 'test' },
        '!constraints': {
          never: ['break builds'],
          always: ['test code'],
        },
        '~procedures': {
          test: {
            steps: ['write test', 'run test', 'verify coverage'],
          },
        },
      };

      const result = compiler.compile(context, 'claude');

      expect(result).toContain('CRITICAL: NEVER');
      expect(result).toContain('IMPORTANT: ALWAYS');
      expect(result).toContain('### Procedure: test');
      expect(result).toMatch(/1\.\s+write test/);
      expect(result).toMatch(/2\.\s+run test/);
      expect(result).toMatch(/3\.\s+verify coverage/);
    });
  });

  describe('Output Format: GPT', () => {
    it('should format output with markdown headers and emoji markers', () => {
      const context: Context = {
        '@context': { type: 'feature', id: 'test' },
        '!constraints': {
          never: ['skip validation'],
          always: ['sanitize input'],
        },
      };

      const result = compiler.compile(context, 'gpt');

      expect(result).toContain('### Requirements');
      expect(result).toContain('🔴 NEVER skip validation');
      expect(result).toContain('⚠️ ALWAYS sanitize input');
    });

    it('should format procedures with markdown numbered lists', () => {
      const context: Context = {
        '@context': { type: 'domain', id: 'test' },
        '~procedures': {
          build: {
            steps: ['clean', 'compile', 'bundle'],
          },
        },
      };

      const result = compiler.compile(context, 'gpt');

      expect(result).toContain('### Procedure: build');
      expect(result).toContain('1. clean');
      expect(result).toContain('2. compile');
      expect(result).toContain('3. bundle');
    });
  });

  describe('Output Format: Minimal', () => {
    it('should strip all markers and use semicolon separation', () => {
      const context: Context = {
        '@context': { type: 'adr', id: 'test' },
        '!constraints': {
          never: ['use globals'],
          always: ['use strict mode'],
          threshold: { loc: 200 },
        },
      };

      const result = compiler.compile(context, 'minimal');

      expect(result).not.toContain('CRITICAL');
      expect(result).not.toContain('IMPORTANT');
      expect(result).not.toContain('##');
      expect(result).toContain('never use globals');
      expect(result).toContain('always use strict mode');
      expect(result).toContain('threshold: LOC must not exceed 200');
      expect(result).toContain(';'); // Semicolon separated
    });

    it('should flatten procedures into single line', () => {
      const context: Context = {
        '@context': { type: 'feature', id: 'test' },
        '~procedures': {
          deploy: {
            steps: ['build', 'test', 'deploy'],
          },
        },
      };

      const result = compiler.compile(context, 'minimal');

      expect(result).not.toContain('\n'); // Single line
      expect(result).toContain('build; test; deploy');
    });
  });

  describe('Emit Directives', () => {
    it('should handle position and repeat directives', () => {
      const context: Context = {
        '@context': { type: 'root', id: 'test' },
        '!constraints': {
          never: ['ignore errors'],
        },
        '@emit': {
          position: ['start', 'end'],
          repeat: 3,
          priority: 'critical',
        },
      };

      const result = compiler.compile(context, 'claude');

      // Critical constraint should appear at start and end
      expect(result).toContain('CRITICAL: NEVER ignore errors');

      // With repeat > 2, should also appear in middle
      const matches = result.match(/CRITICAL.*NEVER ignore errors/g);
      expect(matches).toBeTruthy();
      expect(matches?.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('Dependencies', () => {
    it('should compile ADR dependencies', () => {
      const context: Context = {
        '@context': { type: 'feature', id: 'test' },
        '>dependencies': {
          adrs: {
            always: ['ADR-001', 'ADR-002'],
            conditional: [
              {
                when: 'using authentication',
                load: ['ADR-AUTH-001', 'ADR-AUTH-002'],
              },
            ],
          },
        },
      };

      const result = compiler.compile(context, 'claude');

      expect(result).toContain('### Dependencies');
      expect(result).toContain('Always load ADRs: ADR-001, ADR-002');
      expect(result).toContain('When using authentication: load ADR-AUTH-001, ADR-AUTH-002');
    });

    it('should compile domain dependencies', () => {
      const context: Context = {
        '@context': { type: 'feature', id: 'test' },
        '>dependencies': {
          domains: ['auth', 'database', 'api'],
        },
      };

      const result = compiler.compile(context, 'claude');

      expect(result).toContain('Required domains: auth, database, api');
    });
  });

  describe('Precedence Rules', () => {
    it('should validate precedence hierarchy', () => {
      const parent: Context = {
        '@context': { type: 'root', id: 'parent', precedence: 100 },
      };

      const invalidChild: Context = {
        '@context': { type: 'domain', id: 'child', precedence: 150 }, // Higher than parent
      };

      expect(() => compiler.mergeWithParent(invalidChild, parent)).toThrow(
        /cannot have lower precedence than parent/
      );
    });
  });

  describe('Integration Tests', () => {
    it('should compile a complete context with all features', () => {
      const context: Context = {
        '@context': {
          type: 'domain',
          id: 'auth-system',
          version: 1,
          precedence: 50,
        },
        '^inherit': 'root-security',
        '!constraints': {
          never: ['store plaintext passwords', 'trust client input'],
          always: ['hash passwords', 'validate tokens', 'use HTTPS'],
          threshold: {
            loc: 500,
            files: 15,
            action: 'warn',
          },
        },
        '~procedures': {
          authenticate: {
            pre: ['validate request format'],
            steps: {
              first: 'extract credentials',
              second: 'verify against database',
              third: 'generate token',
              fourth: 'set secure cookie',
            },
            post: ['log authentication event'],
            validate: ['token is valid', 'cookie is httpOnly'],
          },
        },
        '&triggers': {
          paths: ['src/auth/**/*.ts'],
          imports: {
            packages: ['bcrypt', 'jsonwebtoken'],
          },
          keywords: {
            strong: ['password', 'token', 'session'],
            weak: ['user', 'login'],
          },
        },
        '@emit': {
          position: ['start', 'end'],
          repeat: 2,
          priority: 'critical',
        },
        '>dependencies': {
          adrs: {
            always: ['ADR-SEC-001'],
            conditional: [
              {
                when: 'implementing OAuth',
                load: ['ADR-OAUTH-001'],
              },
            ],
          },
          domains: ['database', 'crypto'],
        },
      };

      const result = compiler.compile(context, 'claude');

      // Check all major sections are present
      expect(result).toContain('Context: domain/auth-system');
      expect(result).toContain('Version: 1');
      expect(result).toContain('CRITICAL: NEVER store plaintext passwords, trust client input');
      expect(result).toContain('IMPORTANT: ALWAYS hash passwords, validate tokens, use HTTPS');
      expect(result).toContain('### Procedure: authenticate');
      expect(result).toContain('### Triggers');
      expect(result).toContain('### Dependencies');
      expect(result).toContain('## REMINDERS');
    });

    it('should use compile helper function', () => {
      const context: Context = {
        '@context': { type: 'root', id: 'test' },
        '!constraints': {
          never: ['break production'],
        },
      };

      const result = compile(context, 'claude');

      expect(result).toContain('CRITICAL: NEVER break production');
    });

    it('should handle empty context gracefully', () => {
      const context: Context = {
        '@context': { type: 'feature', id: 'empty' },
      };

      const result = compiler.compile(context, 'minimal');

      expect(result).toBeDefined();
      expect(result.length).toBeGreaterThan(0);
    });

    it('should deduplicate repeated constraints in minimal format', () => {
      const context: Context = {
        '@context': { type: 'root', id: 'test' },
        '!constraints': {
          never: ['use eval', 'use eval'], // Duplicate
        },
      };

      const result = compiler.compile(context, 'minimal');

      const evalCount = (result.match(/never use eval/g) || []).length;
      expect(evalCount).toBe(1); // Should deduplicate
    });
  });
});
