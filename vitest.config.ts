import { defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    setupFiles: ['client/src/test/setup.ts'],
    projects: [
      { extends: true, test: { name: 'node', include: ['shared/**/*.test.ts', 'server/**/*.test.ts'], environment: 'node' } },
      { extends: true, test: { name: 'client', include: ['client/**/*.test.{ts,tsx}'], environment: 'jsdom' } },
    ],
  },
});
