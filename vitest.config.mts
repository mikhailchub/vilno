import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// Unit tests run without a database and without Docker, so only `tests/unit` is picked up here.
// API and end-to-end suites get their own runners.
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.{ts,mts}'],
    environment: 'node',
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // The real package throws outside a React Server context; unit tests import server
      // modules directly, so they get an inert stub instead.
      'server-only': fileURLToPath(new URL('./tests/stubs/server-only.ts', import.meta.url)),
    },
  },
});
