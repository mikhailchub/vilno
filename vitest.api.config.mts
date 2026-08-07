import { fileURLToPath } from 'node:url';

import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

// The API suite is a client of the running application, exactly like the browser is: it
// speaks HTTP to Route Handlers and never imports a server module (§2). That is why there
// is no 'server-only' alias here — an accidental import of src/server should fail loudly.
//
// The address follows WEB_PORT from .env, so the suite lands on whatever port the stack the
// reviewer just started is published on, without a second place to keep in sync.
const fileEnv = loadEnv('', process.cwd(), '');
const port = process.env.WEB_PORT ?? fileEnv.WEB_PORT ?? '3000';

// The notification poll only fires for a booking ending inside NOTIFY_BEFORE_MINUTES, and no
// HTTP client can move the clock: a booking has to start in the future and last at least
// half an hour, so with the product default of ten minutes the condition is unreachable from
// outside. The suite therefore reads the horizon the stack under test is running with and
// aims inside it; the specs that need one wide enough to reach a bookable day say so and
// skip when it is not there. CI runs that job with a wide one.
const notifyBefore = process.env.NOTIFY_BEFORE_MINUTES ?? fileEnv.NOTIFY_BEFORE_MINUTES ?? '10';

export default defineConfig({
  test: {
    include: ['tests/api/**/*.spec.ts'],
    setupFiles: ['./tests/api/support/cleanup.ts'],
    environment: 'node',
    env: {
      TEST_BASE_URL: process.env.TEST_BASE_URL ?? `http://localhost:${port}`,
      NOTIFY_BEFORE_MINUTES: notifyBefore,
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
