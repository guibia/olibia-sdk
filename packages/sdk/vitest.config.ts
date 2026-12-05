import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // `type-tests/` es una app de muestra: se revisa con `tsc`, no se corre.
    include: ['src/**/*.test.{ts,tsx}'],
    testTimeout: 30_000
  }
});
