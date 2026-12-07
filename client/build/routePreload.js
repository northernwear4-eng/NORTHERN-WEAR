/**
 * Build-time plugin: start downloading the page's own code while the main bundle loads.
 *
 * Without it a first visit to /faq goes HTML → main bundle → run it → router asks for
 * FaqPage.js → render: the page chunk waits for the whole bundle to download and run.
 * This plugin reads the public routes from src/routes.jsx, finds each page's chunk (and
 * the chunks and CSS it imports) in the finished bundle, and writes a tiny inline script
 * into index.html that adds <link rel="modulepreload"> for whichever route was opened.
 *
 * The same table goes to dist/.vite/route-preload.json for build/prerender.js, which
 * writes those links straight into each prerendered page instead of the script.
 *
 * Only the public part of the router is read: account and admin pages sit behind a
 * sign-in check that has to finish first anyway.
 */
import fs from 'node:fs';
import path from 'node:path';

/** 'styles/:slug' → '^/styles/[^/]+/?$' */
const toPattern = (p) => `^/${p.replace(/:[A-Za-z]+/g, '[^/]+')}${p ? '/?' : ''}$`;

export function publicRoutes(routerFile) {
  const src = fs.readFileSync(routerFile, 'utf8');
  // The public block runs from the first PublicLayout to the account section.
  const start = src.indexOf('element: <PublicLayout />');
  const end = src.indexOf("path: 'account'");
  const block = src.slice(start, end > start ? end : undefined);
  const routes = [];
  const re = /\{\s*(index: true|path: '([^']+)'),\s*\.\.\.page\(\(\) => import\('@\/pages\/([^']+)'\)/g;
  for (const m of block.matchAll(re)) {
    const routePath = m[1] === 'index: true' ? '' : m[2];
    // Skip the catch-all, and index routes nested under a guarded path (learn/:id): only the
    // home page is the index of the public layout itself.
    if (routePath.includes('*') || (routePath === '' && routes.some((r) => r.path === ''))) continue;
    routes.push({ path: routePath, pattern: toPattern(routePath), page: m[3] });
  }
  return routes;
}

/**
 * @param routerFile  absolute path to src/routes.jsx
 * @param extra       { [routePath]: [linkAttributes] } more <link>s for one route, e.g. its
 *                    hero photo, which the browser otherwise finds only after React renders.
 */
export function routePreload({ routerFile, extra = {} }) {
  let manifest = null;
  return {
    name: 'northwear:route-preload',
    apply: 'build',
    writeBundle(options) {
      if (!manifest) return; // the server build has no index.html
      const dir = path.join(options.dir, '.vite');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'route-preload.json'), JSON.stringify(manifest));
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle;
        if (!bundle) return html;
        const chunks = Object.values(bundle).filter((c) => c.type === 'chunk');
        const entry = chunks.find((c) => c.isEntry);
        // Already in index.html: the entry and everything it imports statically.
        const have = new Set([entry.fileName, ...entry.imports]);
        const byPage = new Map();
        for (const c of chunks) {
          if (!c.facadeModuleId) continue;
          const rel = path.relative(path.resolve(routerFile, '..', 'pages'), c.facadeModuleId).replace(/\\/g, '/').replace(/\.jsx?$/, '');
          byPage.set(rel, c);
        }
        const filesFor = (chunk) => {
          const out = new Set();
          const walk = (c) => {
            if (!c || out.has(c.fileName) || have.has(c.fileName)) return;
            out.add(c.fileName);
            for (const css of c.viteMetadata?.importedCss || []) out.add(css);
            for (const imp of c.imports) walk(bundle[imp]);
          };
          walk(chunk);
          return [...out];
        };

        // Shared chunks appear under many routes: list each file once and refer to it by number.
        const files = [];
        const idx = (file) => {
          if (!files.includes(file)) files.push(file);
          return files.indexOf(file);
        };
        const table = [];
        const routes = [];
        for (const r of publicRoutes(routerFile)) {
          const chunk = byPage.get(r.page);
          if (!chunk) continue;
          const own = filesFor(chunk);
          table.push([r.pattern, own.map(idx), extra[r.path] || []]);
          routes.push({ path: r.path, pattern: r.pattern, files: own, extra: extra[r.path] || [] });
        }
        if (!table.length) return html;
        manifest = { routes };

        const script = `(function(){var f=${JSON.stringify(files)},t=${JSON.stringify(table)},p=location.pathname;for(var i=0;i<t.length;i++){if(new RegExp(t[i][0]).test(p)){t[i][1].forEach(function(n){var l=document.createElement('link');l.href='/'+f[n];l.crossOrigin='';l.rel=/\\.css$/.test(f[n])?'stylesheet':'modulepreload';document.head.appendChild(l);});t[i][2].forEach(function(a){var l=document.createElement('link');for(var k in a)l.setAttribute(k,a[k]);document.head.appendChild(l);});break;}}})();`;
        return {
          html,
          tags: [{ tag: 'script', attrs: { 'data-route-preload': '' }, children: `\n      // Fetch this page's code alongside the main bundle (generated at build).\n      ${script}\n    `, injectTo: 'head' }],
        };
      },
    },
  };
}
