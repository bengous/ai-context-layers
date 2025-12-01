// Quick test runner to verify compiler implementation
import { ContextCompiler } from './src/compiler';
import type { Context } from './src/types';

const context1: Context = {
  '@context': { type: 'root', id: 'test' },
  '!constraints': {
    never: ['use var', 'commit secrets'],
    always: ['use TypeScript', 'write tests'],
    threshold: { loc: 500, files: 10 },
  },
};

const compiler = new ContextCompiler();
const _result1 = compiler.compile(context1, 'claude');
const context2: Context = {
  '@context': { type: 'domain', id: 'deploy' },
  '~procedures': {
    deploy: {
      pre: ['check tests'],
      steps: ['build', 'test', 'deploy'],
      post: ['verify'],
      validate: ['all green'],
    },
  },
};

const _result2 = compiler.compile(context2, 'claude');
const _result3 = compiler.compile(context1, 'gpt');
const _result4 = compiler.compile(context1, 'minimal');
const context5: Context = {
  '@context': { type: 'domain', id: 'auth', version: 1 },
  '!constraints': {
    never: ['store plaintext passwords'],
    always: ['hash passwords'],
    threshold: { loc: 300, action: 'abort' },
  },
  '~procedures': {
    authenticate: {
      steps: {
        step1: 'validate input',
        step2: 'check credentials',
        step3: 'generate token',
      },
    },
  },
  '&triggers': {
    paths: ['src/auth/**/*.ts'],
    keywords: {
      strong: ['password', 'security'],
      weak: ['user', 'login'],
    },
  },
  '>dependencies': {
    adrs: {
      always: ['ADR-SEC-001'],
    },
    domains: ['crypto', 'database'],
  },
};

const _result5 = compiler.compile(context5, 'claude');
