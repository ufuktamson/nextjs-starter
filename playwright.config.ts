import { randomBytes } from 'node:crypto'; // @module auth

import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run against the production build: run `npm run build` first. The servers below
// are started on dedicated ports so that servers already running for development are not reused
// by accident.
const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${port}`;
const stubPort = Number(process.env.E2E_AUTH_STUB_PORT ?? 4110); // @module auth
// Locally, PLAYWRIGHT_CHANNEL=chrome uses an installed Google Chrome instead of downloading
// Playwright's Chromium (CI installs that with `npx playwright install --with-deps chromium`).
const channel = process.env.PLAYWRIGHT_CHANNEL;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel } },
  ],
  webServer: [
    // @module auth:start
    {
      command: 'node scripts/auth-stub-server.mjs',
      // Any answer means ready; an unauthenticated /v1/users/me answers 401.
      url: `http://127.0.0.1:${stubPort}/v1/users/me`,
      reuseExistingServer: false,
      env: { AUTH_STUB_PORT: String(stubPort), AUTH_STUB_CONTROL: 'true' },
    },
    // @module auth:end
    {
      command:
        process.env.PLAYWRIGHT_DEV === '1' ? 'npm run dev' : 'node .next/standalone/server.js',
      url: `${baseURL}/api/health`,
      reuseExistingServer: false,
      env: {
        PORT: String(port),
        SITE_URL: baseURL,
        LOG_LEVEL: 'warn',
        AUTH_API_URL: `http://127.0.0.1:${stubPort}`, // @module auth
        SESSION_SECRET: randomBytes(32).toString('base64url'), // @module auth
      },
    },
  ],
});
