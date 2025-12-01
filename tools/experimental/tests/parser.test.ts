// Parser Module Tests
// Tests for Phase 1 of the Dynamic Context Language compiler

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ContextParser, ParseError, parse } from '../src/parser';

describe('Parser Module', () => {
  // Helper to load fixtures
  const loadFixture = (filename: string): string => {
    return readFileSync(join(__dirname, 'fixtures', filename), 'utf-8');
  };

  describe('parse() function', () => {
    it('should parse valid context YAML', () => {
      const yaml = loadFixture('valid-context.yaml');
      const ast = parse(yaml);

      expect(ast).toBeDefined();
      expect(ast.type).toBe('ContextFile');
      expect(ast.header).toBeDefined();
      expect(ast.body).toBeDefined();
    });

    it('should throw ParseError for invalid YAML', () => {
      const invalidYaml = `
        @context: [unclosed
        id: test
      `;

      expect(() => parse(invalidYaml)).toThrow(ParseError);
    });

    it('should throw ParseError for missing @context', () => {
      const yaml = `
        id: test
        type: domain
      `;

      expect(() => parse(yaml)).toThrow('Missing required @context header');
    });
  });

  describe('Context Header (@context)', () => {
    it('should parse context header with type and id', () => {
      const yaml = `
        '@context':
          type: domain
          id: test-context
      `;

      const ast = parse(yaml);
      expect(ast.header.contextType).toBe('domain');
      expect(ast.header.id).toBe('test-context');
    });

    it('should parse context header with metadata', () => {
      const yaml = `
        '@context':
          type: feature
          id: my-feature
          version: 2
          precedence: 10
      `;

      const ast = parse(yaml);
      expect(ast.header.metadata).toEqual({
        version: 2,
        precedence: 10,
      });
    });

    it('should validate context type', () => {
      const yaml = `
        '@context':
          type: invalid_type
          id: test
      `;

      expect(() => parse(yaml)).toThrow('Invalid context type');
    });

    it('should require type field', () => {
      const yaml = `
        '@context':
          id: test
      `;

      expect(() => parse(yaml)).toThrow('@context missing required "type" field');
    });

    it('should require id field', () => {
      const yaml = `
        '@context':
          type: root
      `;

      expect(() => parse(yaml)).toThrow('@context missing required "id" field');
    });
  });

  describe('Inheritance (^inherit)', () => {
    it('should parse single inheritance', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '^inherit': base-context
      `;

      const ast = parse(yaml);
      expect(ast.body.inheritance?.value).toBe('base-context');
    });

    it('should parse multiple inheritance', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '^inherit':
          - base-context
          - security-context
      `;

      const ast = parse(yaml);
      expect(ast.body.inheritance?.value).toEqual(['base-context', 'security-context']);
    });
  });

  describe('Constraints (!constraints)', () => {
    it('should parse never constraints', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '!constraints':
          never:
            - "console.log"
            - "eval"
      `;

      const ast = parse(yaml);
      expect(ast.body.constraints?.never).toEqual(['console.log', 'eval']);
    });

    it('should parse always constraints', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '!constraints':
          always:
            - "use strict"
            - "type checking"
      `;

      const ast = parse(yaml);
      expect(ast.body.constraints?.always).toEqual(['use strict', 'type checking']);
    });

    it('should parse threshold constraints', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '!constraints':
          threshold:
            loc: 500
            files: 10
            action: warn
      `;

      const ast = parse(yaml);
      expect(ast.body.constraints?.threshold).toEqual({
        loc: 500,
        files: 10,
        action: 'warn',
      });
    });

    it('should validate threshold action', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '!constraints':
          threshold:
            loc: 500
            action: invalid_action
      `;

      expect(() => parse(yaml)).toThrow('Invalid threshold action');
    });
  });

  describe('Procedures (~procedures)', () => {
    it('should parse procedure with all fields', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '~procedures':
          auth_flow:
            pre:
              - "Load session"
            steps:
              validate: "Validate user"
              auth: "Authenticate"
            post:
              - "Log event"
            validate:
              - "Token exists"
      `;

      const ast = parse(yaml);
      const proc = ast.body.procedures?.procedures.auth_flow;

      expect(proc?.pre).toEqual(['Load session']);
      expect(proc?.steps).toEqual({
        validate: 'Validate user',
        auth: 'Authenticate',
      });
      expect(proc?.post).toEqual(['Log event']);
      expect(proc?.validate).toEqual(['Token exists']);
    });

    it('should parse procedure with array steps', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '~procedures':
          simple_flow:
            steps:
              - "Step 1"
              - "Step 2"
              - "Step 3"
      `;

      const ast = parse(yaml);
      const proc = ast.body.procedures?.procedures.simple_flow;

      expect(proc?.steps).toEqual(['Step 1', 'Step 2', 'Step 3']);
    });

    it('should require steps field', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '~procedures':
          invalid_flow:
            pre:
              - "Pre step"
      `;

      expect(() => parse(yaml)).toThrow('missing required "steps" field');
    });
  });

  describe('Triggers (&triggers)', () => {
    it('should parse paths trigger', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '&triggers':
          paths:
            include:
              - "src/**"
            exclude:
              - "**/*.test.ts"
      `;

      const ast = parse(yaml);
      const paths = ast.body.triggers?.paths as any;

      expect(paths.include).toEqual(['src/**']);
      expect(paths.exclude).toEqual(['**/*.test.ts']);
    });

    it('should parse imports trigger', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '&triggers':
          imports:
            packages:
              - "lodash"
            local:
              - "./utils"
      `;

      const ast = parse(yaml);
      const imports = ast.body.triggers?.imports as any;

      expect(imports.packages).toEqual(['lodash']);
      expect(imports.local).toEqual(['./utils']);
    });

    it('should parse patterns trigger', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '&triggers':
          patterns:
            functions:
              - "handle*"
            classes:
              - "*Controller"
            regex:
              - "^test.*"
      `;

      const ast = parse(yaml);
      const patterns = ast.body.triggers?.patterns;

      expect(patterns?.functions).toEqual(['handle*']);
      expect(patterns?.classes).toEqual(['*Controller']);
      expect(patterns?.regex).toEqual(['^test.*']);
    });

    it('should parse keywords trigger', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '&triggers':
          keywords:
            strong:
              - "security"
            weak:
              - "user"
      `;

      const ast = parse(yaml);
      const keywords = ast.body.triggers?.keywords as any;

      expect(keywords.strong).toEqual(['security']);
      expect(keywords.weak).toEqual(['user']);
    });

    it('should parse requires trigger', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '&triggers':
          requires:
            domains:
              - "auth"
            lazy:
              - "monitoring"
      `;

      const ast = parse(yaml);
      const requires = ast.body.triggers?.requires;

      expect(requires?.domains).toEqual(['auth']);
      expect(requires?.lazy).toEqual(['monitoring']);
    });
  });

  describe('Emit Directives (@emit)', () => {
    it('should parse emit directives', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '@emit':
          position:
            - start
            - 100
            - end
          repeat: 3
          priority: high
          mode: critical
      `;

      const ast = parse(yaml);
      const emit = ast.body.emitDirectives;

      expect(emit?.position).toEqual(['start', 100, 'end']);
      expect(emit?.repeat).toBe(3);
      expect(emit?.priority).toBe('high');
      expect(emit?.mode).toBe('critical');
    });

    it('should validate position values', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '@emit':
          position:
            - "middle"
      `;

      expect(() => parse(yaml)).toThrow('Invalid position value');
    });

    it('should validate priority values', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '@emit':
          priority: super_high
      `;

      expect(() => parse(yaml)).toThrow('Invalid priority');
    });

    it('should validate mode values', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '@emit':
          mode: ultra_verbose
      `;

      expect(() => parse(yaml)).toThrow('Invalid mode');
    });
  });

  describe('Dependencies (>dependencies)', () => {
    it('should parse ADR dependencies', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '>dependencies':
          adrs:
            always:
              - "ADR-001"
            conditional:
              - when: "feature_enabled"
                load:
                  - "ADR-002"
      `;

      const ast = parse(yaml);
      const deps = ast.body.dependencies;

      expect(deps?.adrs?.always).toEqual(['ADR-001']);
      expect(deps?.adrs?.conditional).toEqual([{ when: 'feature_enabled', load: ['ADR-002'] }]);
    });

    it('should parse domain dependencies', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '>dependencies':
          domains:
            - "core"
            - "auth"
      `;

      const ast = parse(yaml);
      expect(ast.body.dependencies?.domains).toEqual(['core', 'auth']);
    });
  });

  describe('Unload Specification (@unload)', () => {
    it('should parse complete unload spec', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '@unload':
          strategy: LRU
          protected:
            - "core"
          conditions:
            - idle_turns: 5
            - token_pressure: 0.8
            - context_switch: true
          retain:
            constraints: true
            procedures: false
      `;

      const ast = parse(yaml);
      const unload = ast.body.unloadSpec;

      expect(unload?.strategy).toBe('LRU');
      expect(unload?.protected).toEqual(['core']);
      expect(unload?.conditions).toEqual([
        { idle_turns: 5 },
        { token_pressure: 0.8 },
        { context_switch: true },
      ]);
      expect(unload?.retain).toEqual({
        constraints: true,
        procedures: false,
      });
    });

    it('should require strategy field', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '@unload':
          protected:
            - "core"
      `;

      expect(() => parse(yaml)).toThrow('@unload missing required "strategy" field');
    });

    it('should validate strategy values', () => {
      const yaml = `
        '@context':
          type: domain
          id: test
        '@unload':
          strategy: RANDOM
      `;

      expect(() => parse(yaml)).toThrow('Invalid unload strategy');
    });
  });

  describe('Complete Context File', () => {
    it('should parse valid fixture file', () => {
      const yaml = loadFixture('valid-context.yaml');
      const ast = parse(yaml);

      // Verify complete structure
      expect(ast.type).toBe('ContextFile');
      expect(ast.header.contextType).toBe('domain');
      expect(ast.header.id).toBe('auth-system');
      expect(ast.body.inheritance).toBeDefined();
      expect(ast.body.constraints).toBeDefined();
      expect(ast.body.procedures).toBeDefined();
      expect(ast.body.triggers).toBeDefined();
      expect(ast.body.emitDirectives).toBeDefined();
      expect(ast.body.dependencies).toBeDefined();
      expect(ast.body.unloadSpec).toBeDefined();
    });

    it('should handle invalid fixture file', () => {
      const yaml = loadFixture('invalid-context.yaml');

      // Should throw because of missing type in @context
      expect(() => parse(yaml)).toThrow('@context missing required "type" field');
    });
  });

  describe('ContextParser class', () => {
    it('should parse YAML to Context structure', () => {
      const parser = new ContextParser();
      const yaml = `
        '@context':
          type: domain
          id: test-context
          version: 1
        '^inherit': base
        '!constraints':
          never:
            - "eval"
      `;

      const context = parser.parse(yaml);

      expect(context['@context'].type).toBe('domain');
      expect(context['@context'].id).toBe('test-context');
      expect(context['@context'].version).toBe(1);
      expect(context['^inherit']).toBe('base');
      expect(context['!constraints']?.never).toEqual(['eval']);
    });

    it('should handle complete context transformation', () => {
      const parser = new ContextParser();
      const yaml = loadFixture('valid-context.yaml');

      const context = parser.parse(yaml);

      // Verify transformation preserves all data
      expect(context['@context'].type).toBe('domain');
      expect(context['@context'].id).toBe('auth-system');
      expect(context['^inherit']).toBe('security-base');
      expect(context['!constraints']).toBeDefined();
      expect(context['~procedures']).toBeDefined();
      expect(context['&triggers']).toBeDefined();
      expect(context['@emit']).toBeDefined();
      expect(context['>dependencies']).toBeDefined();
      expect(context['@unload']).toBeDefined();
    });
  });

  describe('Error Handling', () => {
    it('should provide meaningful error messages', () => {
      const testCases = [
        {
          yaml: `'@context': "not an object"`,
          expectedError: '@context must be an object',
        },
        {
          yaml: `
            '@context':
              type: domain
              id: test
            '!constraints': "not an object"
          `,
          expectedError: '!constraints must be an object',
        },
        {
          yaml: `
            '@context':
              type: domain
              id: test
            '~procedures':
              test_proc:
                steps: 123
          `,
          expectedError: 'Steps must be an array or object',
        },
      ];

      for (const testCase of testCases) {
        expect(() => parse(testCase.yaml)).toThrow(testCase.expectedError);
      }
    });

    it('should handle malformed YAML gracefully', () => {
      const malformedYaml = `
        '@context':
          type: domain
          id: test
        invalid_yaml: [
          unclosed: bracket
      `;

      expect(() => parse(malformedYaml)).toThrow(ParseError);
    });
  });
});
