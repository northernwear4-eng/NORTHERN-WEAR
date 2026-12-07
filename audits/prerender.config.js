import process from 'node:process';
import base from '../playwright.config.js';

/**
 * Checks the production build's prerendered pages in a real browser.
 *   npm run test:prerender
 * Starts the same throwaway API as the e2e tests (seeded, in memory, no real services),
 * builds the client against it with PRERENDER_API, and serves dist with `vite preview`.
 */
const API_PORT = process.env.PRERENDER_TEST_API_PORT || '5193';
const WEB_PORT = process.env.PRERENDER_TEST_WEB_PORT || '5194';

export default {
  ...base,
  testDir: '.',
  testMatch: /prerender\.spec\.js/,
  timeout: 120_000,
  use: { ...base.use, baseURL: `http://localhost:${WEB_PORT}` },
  webServer: [
    {
      command: 'node e2e/start-api.mjs',
      cwd: '..',
      url: `http://localhost:${API_PORT}/api/v1/health`,
      timeout: 240_000,
      reuseExistingServer: false,
      env: { E2E_API_PORT: API_PORT, E2E_WEB_PORT: WEB_PORT },
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      command: `npm run build -w client && npm run preview -w client -- --port ${WEB_PORT} --strictPort`,
      cwd: '..',
      url: `http://localhost:${WEB_PORT}`,
      timeout: 600_000,
      reuseExistingServer: false,
      env: { PRERENDER_API: `http://localhost:${API_PORT}`, API_PROXY: `http://localhost:${API_PORT}` },
    },
  ],
};
