/**
 * `vite preview` serving the build the way Vercel does (see vercel.json):
 *   /faq           → dist/faq.html          (prerendered, when the build made one)
 *   /styles/agbada → dist/styles/agbada.html
 *   /account/...   → dist/app.html          (the plain app shell, for everything else)
 *
 * Without this, preview's single-page fallback would answer /account with dist/index.html,
 * which is now the prerendered home page.
 */
import fs from 'node:fs';
import path from 'node:path';

const PASS_THROUGH = /^\/(api|sitemap\.xml|robots\.txt)(\/|$)/;

export function previewPrerendered() {
  return {
    name: 'northwear:preview-prerendered',
    configurePreviewServer(server) {
      const dist = path.resolve(server.config.root, server.config.build.outDir);
      server.middlewares.use((req, _res, next) => {
        const accept = req.headers.accept || '';
        if ((req.method !== 'GET' && req.method !== 'HEAD') || !accept.includes('text/html')) return next();
        const url = new URL(req.url, 'http://preview.local');
        const pathname = decodeURIComponent(url.pathname);
        if (PASS_THROUGH.test(pathname) || path.extname(pathname)) return next();

        const clean = pathname.replace(/\/+$/, '') || '/';
        const file = clean === '/' ? 'index.html' : `${clean.slice(1)}.html`;
        const target = fs.existsSync(path.join(dist, file)) ? file : fs.existsSync(path.join(dist, 'app.html')) ? 'app.html' : null;
        if (target) req.url = `/${target}${url.search}`;
        next();
      });
    },
  };
}
