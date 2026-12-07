/**
 * Build step 3 of 3: write the public pages out as finished HTML.
 *
 *   1. dist/index.html (from `vite build`) is copied to dist/app.html, the plain app shell
 *      served for every address without a page of its own: account, admin, checkout, a
 *      link with a query string. See vercel.json and build/previewPrerendered.js.
 *   2. With PRERENDER_API set to the API's origin (e.g. https://northwear-api.onrender.com),
 *      every page in the API's sitemap is drawn by dist-ssr/entry-server.js and saved as
 *      dist/<path>.html (home as dist/index.html), with its own title and meta tags, its
 *      stylesheet and code preloads, and the data it was drawn from, so the browser shows
 *      the page at once and the app attaches to it without drawing it again.
 *
 * A page that can't be drawn cleanly is skipped and loads as the app, as before. If the
 * API can't be reached the whole step is skipped. Neither ever fails the build.
 *
 * Optional: PRERENDER_ORIGIN overrides the public address used for canonical links
 * (by default it's the address the sitemap itself lists).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

// The same React (production build) the browser runs, before anything loads it.
process.env.NODE_ENV ??= 'production';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const serverEntry = path.join(root, 'dist-ssr', 'entry-server.js');
const api = (process.env.PRERENDER_API || '').trim().replace(/\/+$/, '');

// Pages that are all about this visitor's own unfinished steps (a booking, a try-on): they
// restore drafts from this browser, so the app always draws them.
const SKIP = new Set(['/book', '/try-on']);
const CONCURRENCY = 4;

const log = (msg) => console.log(`[prerender] ${msg}`);

const escapeAttr = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const unescapeXml = (v) => v.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** The API may be asleep (free hosting spins down when idle): give it time to wake. */
async function fetchSitemap() {
  const url = `${api}/sitemap.xml`;
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(attempt === 1 ? 60_000 : 30_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (error) {
      lastError = error;
      if (attempt < 4) await new Promise((resolve) => setTimeout(resolve, 5_000));
    }
  }
  throw new Error(`${url}: ${lastError?.message || lastError}`);
}

/** <loc> entries → the site's origin and the page paths to draw. */
function readSitemap(xml) {
  const urls = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => new URL(unescapeXml(m[1])));
  if (!urls.length) throw new Error('the sitemap lists no pages');
  const paths = [];
  for (const url of urls) {
    const p = decodeURIComponent(url.pathname).replace(/\/+$/, '') || '/';
    if (SKIP.has(p)) continue;
    if (!/^\/[A-Za-z0-9/_.-]*$/.test(p) || p.includes('..')) {
      log(`skipping ${p}: not a plain path`);
      continue;
    }
    if (!paths.includes(p)) paths.push(p);
  }
  return { origin: urls[0].origin, paths };
}

/** <link>s for a page's own code and styles, from the table build/routePreload.js wrote. */
function linksFor(pathname, table) {
  const route = table?.routes.find((r) => new RegExp(r.pattern).test(pathname));
  if (!route) return '';
  const files = route.files.map((f) => (f.endsWith('.css') ? `<link rel="stylesheet" crossorigin href="/${f}">` : `<link rel="modulepreload" crossorigin href="/${f}">`));
  const extra = route.extra.map(
    (attrs) =>
      `<link ${Object.entries(attrs)
        .map(([k, v]) => `${k}="${escapeAttr(v)}"`)
        .join(' ')}>`
  );
  return [...files, ...extra].join('\n    ');
}

/** The built index.html, filled in for one page. Replacers are functions: page text may contain `$`. */
function pageHtml(template, page, links) {
  let html = template;
  const { title, meta, link, script } = page.head;
  if (/<title[^>]*>[^<]+<\/title>/.test(title)) html = html.replace(/<title>[\s\S]*?<\/title>\s*/, () => '');
  if (/name="description"/.test(meta)) html = html.replace(/<meta name="description"[^>]*>\s*/, () => '');
  // The run-time preloader is for the app shell; this page gets its links written in.
  html = html.replace(/\s*<script data-route-preload[^>]*>[\s\S]*?<\/script>/, () => '');
  const head = [links, title, meta, link, script].filter(Boolean).join('\n    ');
  html = html.replace(/\s*<\/head>/, () => `\n    ${head}\n  </head>`);
  // `<` escaped so nothing in the data can close the script element early.
  const data = JSON.stringify(page.data).replace(/</g, '\\u003c');
  return html.replace('<div id="root"></div>', () => `<div id="root">${page.html}</div>\n    <script id="nw-data" type="application/json">${data}</script>`);
}

const fileFor = (p) => path.join(dist, p === '/' ? 'index.html' : `${p.slice(1)}.html`);

async function main() {
  const started = Date.now();
  const template = await fs.readFile(path.join(dist, 'index.html'), 'utf8');
  await fs.writeFile(path.join(dist, 'app.html'), template);

  const table = JSON.parse(await fs.readFile(path.join(dist, '.vite', 'route-preload.json'), 'utf8').catch(() => 'null'));
  await fs.rm(path.join(dist, '.vite'), { recursive: true, force: true });

  if (!api) {
    log('PRERENDER_API is not set: every page loads as the app (dist/app.html). Set it to the API origin to prerender.');
    return;
  }
  if (!template.includes('<div id="root"></div>')) throw new Error('dist/index.html has no empty <div id="root"></div> to fill');

  let sitemap;
  try {
    sitemap = readSitemap(await fetchSitemap());
  } catch (error) {
    log(`couldn't read the sitemap (${error.message}): skipping, every page loads as the app.`);
    return;
  }
  const origin = (process.env.PRERENDER_ORIGIN || sitemap.origin).replace(/\/+$/, '');
  const { configure, render } = await import(pathToFileURL(serverEntry).href);
  configure({ apiOrigin: api, origin });
  log(`${sitemap.paths.length} pages from ${api}, published at ${origin}`);

  const written = [];
  const skipped = [];
  const queue = [...sitemap.paths];
  const worker = async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      try {
        const page = await render(p);
        if (!page.ok) {
          skipped.push(`${p} (${page.reason})`);
          continue;
        }
        const file = fileFor(p);
        await fs.mkdir(path.dirname(file), { recursive: true });
        await fs.writeFile(file, pageHtml(template, page, linksFor(p, table)));
        written.push(p);
      } catch (error) {
        skipped.push(`${p} (${error?.message || error})`);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  log(`wrote ${written.length} pages in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  if (skipped.length) log(`left to the app: ${skipped.join('; ')}`);
}

main()
  .catch((error) => {
    // Prerendering is an optimisation: report it, never fail the deploy over it.
    log(`skipped: ${error?.stack || error}`);
  })
  // The app's modules keep a few handles open (a BroadcastChannel, keep-alive sockets).
  .finally(() => process.exit(0));
