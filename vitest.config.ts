import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: [
      // 'compiler/**/*.test.ts', // DEPRECATED - See DEPRECATED_TOOLS.md
      // 'compiler/**/*.spec.ts', // DEPRECATED - See DEPRECATED_TOOLS.md
      'scripts/**/*.test.ts',
      'scripts/**/*.spec.ts',
      'tests/**/*.test.ts',
      'tests/**/*.spec.ts',
      'L1/**/*.test.ts',
      'L1/**/*.spec.ts',
      'L2/**/*.test.ts',
      'L2/**/*.spec.ts',
    ],
    exclude: ['**/node_modules/**', '**/dist/**', '**/build/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: [
        // 'compiler/**/*.ts', // DEPRECATED - See DEPRECATED_TOOLS.md
        'scripts/**/*.ts',
        'tests/**/*.ts',
        'L1/**/*.ts',
        'L2/**/*.ts',
      ],
      exclude: [
        'node_modules/',
        'dist/',
        'build/',
        '*.config.ts',
        '**/*.test.ts',
        '**/*.spec.ts',
        '**/*.d.ts',
      ],
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@compiler': path.resolve(__dirname, './compiler'),
      '@schema': path.resolve(__dirname, './schema'),
      '@scripts': path.resolve(__dirname, './scripts'),
      '@tests': path.resolve(__dirname, './tests'),
      '@L1': path.resolve(__dirname, './L1'),
      '@L2': path.resolve(__dirname, './L2'),
    },
  },
});
