import React, { startTransition } from 'react';
import ReactDOM from 'react-dom/client';
import { matchRoutes } from 'react-router-dom';
import { hydrate as restoreQueries } from '@tanstack/react-query';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/600-italic.css';
import './styles/global.scss';
import { App } from './App';
import { routes } from './routes';
import { createAppRouter } from './router';
import { queryClient } from '@/lib/queryClient';
import { qk } from '@/lib/endpoints';
import { applySiteContent } from '@/config/site';
import { setLandedFromHtml } from '@/lib/landing';
import { setSiteOrigin } from '@/lib/origin';

/*
 * Start-up. Most public pages arrive as finished HTML, written at build time by
 * build/prerender.js along with the data it was drawn from (<script id="nw-data">).
 * Then React attaches to that HTML instead of drawing the page again: the visitor reads
 * from the first paint, and the page becomes interactive without anything moving.
 * Everything else (account, admin, a link with a query string) is drawn here as usual.
 */

const container = document.getElementById('root');

function readPrerendered() {
  const el = document.getElementById('nw-data');
  if (!el) return null;
  try {
    return JSON.parse(el.textContent);
  } catch {
    return null;
  }
}

const samePath = (a, b) => (a.replace(/\/+$/, '') || '/') === (b.replace(/\/+$/, '') || '/');

/** Loads the code for the page being opened, so React can attach to its HTML in one pass. */
async function loadPageCode() {
  const pending = (matchRoutes(routes, window.location) || []).filter((m) => m.route.lazy);
  await Promise.all(
    pending.map(async ({ route }) => {
      const mod = await route.lazy();
      Object.assign(route, { ...mod, lazy: undefined });
    })
  );
}

/** Resolves once the router has the current page's code. */
const routerReady = (router) =>
  router.state.initialized
    ? Promise.resolve()
    : new Promise((resolve) => {
        const stop = router.subscribe((state) => {
          if (state.initialized) {
            stop();
            resolve();
          }
        });
      });

function logMismatch(error, info) {
  // React has quietly redrawn the part that differed, so the visitor sees the right page,
  // but it costs time on a slow phone. Worth fixing whenever it shows up here.
  console.error('[prerender] The page HTML and the app disagreed; React redrew that part.', error, info?.componentStack || '');
}

/**
 * Puts the data the HTML was built from into the cache. It goes in as if fetched this
 * moment, so the render that attaches to the HTML sees exactly what the build saw instead
 * of starting refetches (and their "updating…" states) half-way through.
 * Returns what to do once the page is live: refresh whatever the build saw a while ago.
 */
function restorePrerenderedData(pre) {
  const now = Date.now();
  const queries = pre.queries?.queries || [];
  const builtAt = Math.min(now, ...queries.map((q) => q.state.dataUpdatedAt || now));
  for (const q of queries) q.state.dataUpdatedAt = now;
  restoreQueries(queryClient, pre.queries);
  const site = queryClient.getQueryData(qk.site);
  if (site) applySiteContent(site);
  if (pre.origin) setSiteOrigin(pre.origin);
  const restored = new Set(queries.map((q) => q.queryHash));
  return () => {
    if (now - builtAt > 60_000) queryClient.invalidateQueries({ predicate: (q) => restored.has(q.queryHash) });
  };
}

async function start() {
  const pre = readPrerendered();
  const onLive = pre ? restorePrerenderedData(pre) : undefined;

  // Only the exact page it was built for: a query string (filters, a search) changes what
  // that page shows, so then it's drawn fresh.
  const attach = Boolean(pre && container.firstElementChild && samePath(pre.path, window.location.pathname) && !window.location.search);

  if (attach) {
    setLandedFromHtml(true);
    await loadPageCode();
    const router = createAppRouter({ prerendered: true });
    // From the first navigation on, React draws each page and it animates in as usual.
    const stop = router.subscribe(() => {
      setLandedFromHtml(false);
      stop();
    });
    // As a transition, so attaching works in short slices and never blocks a tap for long.
    // (Safe here: every route this page needs is already loaded, so the router won't
    // change while React works through it.)
    startTransition(() => {
      ReactDOM.hydrateRoot(
        container,
        <React.StrictMode>
          <App router={router} onLive={onLive} />
        </React.StrictMode>,
        { onRecoverableError: logMismatch }
      );
    });
    return;
  }

  const router = createAppRouter();
  // Draw once the page's code is here, so it appears in one step instead of the loading
  // screen first: HTML already on screen waits as long as that takes, a blank page only
  // briefly before showing the loading screen.
  await (container.firstElementChild ? routerReady(router) : Promise.race([routerReady(router), new Promise((resolve) => setTimeout(resolve, 400))]));
  // Not as a transition: React Router starts listening to the router when this first render
  // commits, and a render split into slices could miss the page code arriving in between.
  ReactDOM.createRoot(container).render(
    <React.StrictMode>
      <App router={router} onLive={onLive} />
    </React.StrictMode>
  );
}

start();
