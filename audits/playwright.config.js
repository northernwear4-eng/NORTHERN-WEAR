import base from '../playwright.config.js';

/** Accessibility audit: same servers as the e2e tests, its own folder. `npm run test:a11y` */
export default {
  ...base,
  testDir: '.',
  testMatch: /a11y\.spec\.js/,
  timeout: 900_000,
  webServer: base.webServer.map((s) => ({ ...s, cwd: '..' })),
};
