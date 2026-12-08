import { test, expect } from '@playwright/test';

/**
 * The prerendered build, as a visitor meets it (see client/build/prerender.js).
 * `npm run test:prerender` runs this against a fresh build; see prerender.config.js.
 */

// One of each kind of public page (slugs from the demo seed).
const PAGES = [
  '/',
  '/collections',
  '/collections/the-sallah-edit',
  '/styles/kano-babban-riga',
  '/fabrics',
  '/fabrics/midnight-shadda',
  '/market',
  '/market/c/shadda-and-brocade',
  '/market/midnight-shadda',
  '/academy',
  '/academy/foundations-of-tailoring',
  '/careers',
  '/careers/apprenticeship',
  '/careers/hand-embroiderer',
  '/blog',
  '/blog/how-to-measure-for-a-babban-riga-at-home',
  '/about',
  '/contact',
  '/faq',
  '/verify',
];

// A browser that has been here before: dark mode, something saved, and an old copy of the
// business details that no longer matches what the page was built with.
const LIVED_IN = {
  'nw-theme': 'dark',
  'nw-wishlist': JSON.stringify(['000000000000000000000000']),
  'nw-site': JSON.stringify({
    business: { name: 'North Wear (old copy)', city: 'Zaria', address: '1 Old Road, Zaria', phone: '+234 800 000 0000', whatsapp: '2348000000000', email: 'old@example.com', social: {} },
    hours: [],
    home: null,
  }),
};

const isAppJs = (url) => /\/assets\/.+\.js$/.test(new URL(url).pathname);

/** Console errors that mean the HTML and the app disagreed, or the page broke. */
function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (/Failed to load resource/.test(text)) return; // a signed-out 401 is expected
    errors.push(text);
  });
  return errors;
}

async function livedIn(page, { dismissed } = {}) {
  await page.addInitScript(
    ({ local, dismissed: key }) => {
      for (const [k, v] of Object.entries(local)) localStorage.setItem(k, v);
      if (key) sessionStorage.setItem('nw-announce-dismissed', key);
      // Remember the heading the HTML arrived with, before any script runs.
      document.addEventListener('readystatechange', () => {
        if (document.readyState === 'interactive') window.__htmlHeading = document.querySelector('main h1');
      });
    },
    { local: LIVED_IN, dismissed }
  );
}

/** The theme toggle's label settles once the app is live: our signal that it has attached. */
const live = (page) => expect(page.getByRole('button', { name: 'Switch to light mode' }).first()).toBeAttached();

test.describe('prerendered pages', () => {
  test('arrive as finished HTML with their own title and data', async ({ request }) => {
    for (const path of PAGES) {
      const res = await request.get(path, { headers: { accept: 'text/html' } });
      expect(res.status(), path).toBe(200);
      const html = await res.text();
      expect(html, `${path}: page content in the HTML`).toMatch(/<main[^>]*>[\s\S]*<h1[^>]*>[^<]+/);
      expect(html, `${path}: its data`).toContain('<script id="nw-data" type="application/json">');
      expect(html, `${path}: its own title`).toMatch(/<title data-rh="true">[^<]+<\/title>/);
      expect(html.match(/<title/g), `${path}: one title`).toHaveLength(1);
      expect(html, `${path}: no run-time preloader`).not.toContain('data-route-preload');
      expect(html.includes('\0'), `${path}: no stray zero bytes`).toBe(false);
    }
  });

  test('the app attaches to every page without redrawing it, even in a lived-in browser', async ({ page }) => {
    const errors = watchErrors(page);
    await livedIn(page);
    for (const path of PAGES) {
      await page.goto(path);
      await live(page);
      const kept = await page.evaluate(() => Boolean(window.__htmlHeading) && window.__htmlHeading === document.querySelector('main h1'));
      expect(kept, `${path}: React attached to the HTML instead of drawing a new page`).toBe(true);
      expect(errors, path).toEqual([]);
    }
  });

  test('read well before any JavaScript runs: theme, closed announcement, styles', async ({ page, request }) => {
    const html = await (await request.get('/faq', { headers: { accept: 'text/html' } })).text();
    const announce = html.match(/data-announce="(nw-announce-[a-z0-9-]+)"/)?.[1];
    await page.route((url) => isAppJs(url.href), (route) => route.abort());

    await livedIn(page);
    await page.goto('/faq');
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    // Dark mode shows the sun (switch to light); the moon waits for light mode.
    const toggle = page.getByRole('button', { name: 'Switch between light and dark' }).first();
    await expect(toggle.locator('svg').first()).toBeVisible();
    await expect(toggle.locator('svg').nth(1)).toBeHidden();
    // The page's own stylesheet is in the HTML: the heading is set in the display face.
    const font = await page.locator('main h1').evaluate((el) => getComputedStyle(el).fontFamily);
    expect(font).toMatch(/Cormorant/i);
    if (announce) await expect(page.locator(`[data-announce="${announce}"]`)).toBeVisible();

    if (announce) {
      const closed = await page.context().newPage();
      await closed.route((url) => isAppJs(url.href), (route) => route.abort());
      await livedIn(closed, { dismissed: announce });
      await closed.goto('/faq');
      await expect(closed.locator('main h1')).toBeVisible();
      await expect(closed.locator(`[data-announce="${announce}"]`)).toBeHidden();
      await closed.close();
    }
  });

  test('keeps the reader where they scrolled while the app was loading', async ({ page }) => {
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    await page.route(/\/assets\/index-[^/]+\.js$/, async (route) => {
      await gate;
      await route.continue();
    });
    await livedIn(page);
    await page.goto('/about', { waitUntil: 'commit' });
    await expect(page.locator('main h1')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 1200));
    release();
    await live(page);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(1100);
  });

  test('moves on to other pages as the app, and back', async ({ page }) => {
    const errors = watchErrors(page);
    await livedIn(page);
    await page.goto('/blog');
    await live(page);
    const first = page.locator('main a[href^="/blog/"]').first();
    const href = await first.getAttribute('href');
    await first.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator('main h1')).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/blog$/);
    await expect(page.locator('main h1')).toBeVisible();
    await page.getByRole('link', { name: 'Academy' }).first().click();
    await expect(page).toHaveURL(/\/academy$/);
    await expect(page.locator('main h1')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('pages without HTML of their own load as the app', async ({ page, request }) => {
    const errors = watchErrors(page);
    const shell = await (await request.get('/cart', { headers: { accept: 'text/html' } })).text();
    expect(shell).not.toContain('nw-data');
    expect(shell).toContain('<div id="root"></div>');

    await livedIn(page);
    await page.goto('/cart');
    await expect(page.locator('main h1')).toBeVisible();
    // A query string changes what the page shows, so it's drawn fresh over the HTML.
    await page.goto('/collections?sort=newest');
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('main a[href^="/styles/"]').first()).toBeVisible();
    expect(errors).toEqual([]);
  });
});
