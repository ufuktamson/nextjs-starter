// @module auth (the whole file belongs to the optional auth module)
import { randomBytes } from 'node:crypto';

import { defineConfig, devices } from '@playwright/test';

// Auth journeys against a real API instead of the stub: LIVE_API_URL is required, for example the
// NestJS starter's `docker compose up`. Run `npm run build` first; see docs/modules/auth.md.
// Tools such as Knip load this file without it, so a missing value fails the run, not the import.
const apiUrl = process.env.LIVE_API_URL ?? '';
const missingApiUrl = `node -e "console.error('Set LIVE_API_URL to the base URL of the auth API.'); process.exit(1)"`;
const port = Number(process.env.E2E_PORT ?? 3150);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: './e2e-live',
  // One worker: the journeys share the API's rate limits and one of them stops the API.
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_CHANNEL },
    },
  ],
  webServer: {
    command: apiUrl ? 'node .next/standalone/server.js' : missingApiUrl,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    env: {
      PORT: String(port),
      SITE_URL: baseURL,
      LOG_LEVEL: 'warn',
      AUTH_API_URL: apiUrl,
      // The tests act as a trusted proxy that sets X-Forwarded-For for each simulated visitor.
      AUTH_FORWARD_CLIENT_ADDRESS: 'true',
      SESSION_SECRET: randomBytes(32).toString('base64url'),
    },
  },
});
