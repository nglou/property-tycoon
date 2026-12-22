import { defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
  // Starting the browser takes a few seconds.
  test: { include: ['tests/browser/**/*.test.ts'], testTimeout: 30_000, hookTimeout: 30_000 },
});
