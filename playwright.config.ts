import { defineConfig, devices } from '@playwright/test';
import { loadEnv } from 'vite';

const fileEnv = loadEnv('', process.cwd(), '');
const port = Number(process.env.E2E_PORT ?? process.env.WEB_PORT ?? fileEnv.WEB_PORT ?? 3100);
const externalBaseUrl = process.env.TEST_BASE_URL;
const baseURL = externalBaseUrl ?? `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  // One worker everywhere, not only in CI: every spec talks to the same server and the same
  // database as the same seeded user, so parallel workers do not isolate anything — they
  // only make the suite race itself, and a local run then behaves unlike the CI run it is
  // meant to predict.
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'off',
    video: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer:
    externalBaseUrl === undefined
      ? {
          command: `npm run build && npm run start -- -p ${port}`,
          url: baseURL,
          // The documented local path already runs this production build in Compose. CI
          // has no existing server and exercises the command above itself.
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        }
      : undefined,
});
