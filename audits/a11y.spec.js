/**
 * WCAG 2.1 AA audit with axe-core, in a real browser, across the public site,
 * a customer's account and the admin, at desktop width and on a 360px phone,
 * in light and dark themes. Any violation fails the run and is listed by page.
 */
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signIn } from '../e2e/helpers.js';

const PUBLIC = ['/', '/collections', '/styles/kano-babban-riga', '/customise/kano-babban-riga', '/fabrics', '/market', '/market/c/shadda-and-brocade', '/market/midnight-shadda', '/try-on', '/book', '/academy', '/academy/foundations-of-tailoring', '/careers', '/careers/client-stylist', '/careers/apprenticeship', '/blog', '/blog/how-to-measure-for-a-babban-riga-at-home', '/about', '/contact', '/faq', '/privacy', '/terms', '/login', '/register', '/verify', '/no-such-page'];
const ACCOUNT = ['/account', '/account/orders', '/account/try-ons', '/account/measurements', '/account/appointments', '/account/learning', '/account/settings', '/cart', '/checkout'];
const ADMIN = ['/admin', '/admin/orders', '/admin/market', '/admin/market/new', '/admin/customers', '/admin/applicants', '/admin/cohorts', '/admin/content', '/admin/content?tab=journal', '/admin/content?tab=faq', '/admin/content?tab=messages', '/admin/settings', '/admin/settings?tab=hours', '/admin/settings?tab=tryon', '/admin/settings?tab=emails'];

const VIEWPORTS = { desktop: { width: 1280, height: 800 }, phone: { width: 360, height: 740 } };
const report = [];

async function audit(page, path, label) {
  await page.goto(path);
  await page.waitForLoadState('networkidle').catch(() => {});
  // Let skeletons resolve and entrance animations settle before measuring contrast.
  await page.waitForTimeout(700);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  for (const v of violations) {
    report.push({ page: path, where: label, rule: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 4).map((n) => `${n.target.join(' ')} :: ${n.failureSummary?.split('\n').slice(1, 2).join(' ')}`) });
  }
}

for (const [vp, size] of Object.entries(VIEWPORTS)) {
  for (const theme of ['light', 'dark']) {
    test.describe(`${vp}, ${theme}`, () => {
      test.use({ viewport: size, colorScheme: theme });
      test.beforeEach(async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem('nw-theme', t), theme);
      });

      test('public pages', async ({ page }) => {
        for (const p of PUBLIC) await audit(page, p, `${vp}/${theme}`);
      });
      test('customer account', async ({ page }) => {
        await signIn(page, 'amina@northwear.test');
        for (const p of ACCOUNT) await audit(page, p, `${vp}/${theme}`);
      });
      test('admin', async ({ page }) => {
        await signIn(page, 'admin@northwear.test');
        for (const p of ADMIN) await audit(page, p, `${vp}/${theme}`);
        // One order in detail: who has it, the activity log, the side panels.
        await page.goto('/admin/orders?view=table&status=active');
        const href = await page.locator('table tbody tr a').first().getAttribute('href', { timeout: 30_000 });
        await audit(page, href, `${vp}/${theme}`);
      });
      test('tailor', async ({ page }) => {
        // A team member's dashboard leads with My work.
        await signIn(page, 'tutor@northwear.test');
        await audit(page, '/admin', `${vp}/${theme}`);
      });
    });
  }
}

test.afterAll(() => {
  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync('test-results/a11y-report.json', JSON.stringify(report, null, 2));
  const summary = report.map((r) => `${r.where} ${r.page}  [${r.impact}] ${r.rule}: ${r.help}\n    ${r.nodes.join('\n    ')}`).join('\n');
  expect(report, `Accessibility violations:\n${summary}`).toHaveLength(0);
});
