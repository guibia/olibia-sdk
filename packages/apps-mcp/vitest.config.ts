import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Las pruebas de las herramientas de proyecto compilan apps de ejemplo con esbuild y con TypeScript.
    testTimeout: 60_000,
    hookTimeout: 60_000
  }
});
