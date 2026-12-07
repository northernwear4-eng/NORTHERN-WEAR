import { defineConfig, devices } from '@playwright/test';
import process from 'node:process';

/**
 * End-to-end happy paths against a throwaway API and the Vite dev server.
 *   npm run e2e            (uses your installed Google Chrome)
 * See e2e/start-api.mjs for how the API is kept away from real services.
 */
const API_PORT = process.env.E2E_API_PORT || '5190';
const WEB_PORT = process.env.E2E_WEB_PORT || '5191';

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    channel: process.env.PW_CHANNEL || 'chrome',
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'node e2e/start-api.mjs',
      url: `http://localhost:${API_PORT}/api/v1/health`,
      timeout: 240_000,
      reuseExistingServer: !process.env.CI,
      env: { E2E_API_PORT: API_PORT, E2E_WEB_PORT: WEB_PORT },
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      command: `npm run dev -w client -- --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      timeout: 120_000,
      reuseExistingServer: !process.env.CI,
      env: { API_PROXY: `http://localhost:${API_PORT}` },
    },
  ],
});
