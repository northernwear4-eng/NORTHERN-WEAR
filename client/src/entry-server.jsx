/**
 * Build-time renderer for the public pages (used by build/prerender.js, never shipped to
 * browsers). It draws a page exactly as the app would, with the same routes, providers
 * and data, so the browser can attach to the HTML instead of drawing it again.
 *
 * Data: a page asks for what it needs through React Query as usual. A render pass
 * records those requests; we fetch them and draw again, until the page asks for nothing
 * new. Only public, anonymous data is ever fetched: never a cart, an account or anything
 * admin. Those parts render in their signed-out state and fill in once the page is live.
 */
import { StrictMode } from 'react';
import { Buffer } from 'node:buffer';
import { Writable } from 'node:stream';
import { renderToPipeableStream } from 'react-dom/server';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router-dom/server';
import { dehydrate, skipToken } from '@tanstack/react-query';
import { AppProviders } from './App';
import { routes } from './routes';
import { createQueryClient } from '@/lib/queryClient';
import { http } from '@/lib/api';
import { setLandedFromHtml } from '@/lib/landing';
import { setSiteOrigin } from '@/lib/origin';

const FUTURE = { v7_relativeSplatPath: true };
const MAX_PASSES = 5;
const RENDER_TIMEOUT = 20_000;

let siteOrigin = 'https://northwear.ng';

/** Where the API lives and which address the pages are published at (for canonical links). */
export function configure({ apiOrigin, origin }) {
  http.defaults.baseURL = `${apiOrigin.replace(/\/+$/, '')}/api/v1`;
  siteOrigin = origin.replace(/\/+$/, '');
  setSiteOrigin(siteOrigin);
  // Components start in their settled, visible state: this HTML is what people see first.
  setLandedFromHtml(true);
}

/**
 * Public data only. Every public query key starts with 'public' (lib/endpoints.js);
 * appointment slots change by the minute, so they're always fetched live.
 */
const isPublic = (key) => Array.isArray(key) && key[0] === 'public' && key[1] !== 'slots';

const isEnabled = (query) => {
  const { enabled, queryFn } = query.options;
  if (!queryFn || queryFn === skipToken) return false;
  return (typeof enabled === 'function' ? enabled(query) : enabled) !== false;
};

/** The same public data serves many pages (site details, filters): fetch each once per build. */
const fetched = new Map();

async function fill(queryClient, query) {
  if (!fetched.has(query.queryHash)) {
    fetched.set(
      query.queryHash,
      query.fetch().then(
        () => ({ data: query.state.data }),
        (error) => ({ error })
      )
    );
    return fetched.get(query.queryHash);
  }
  const result = await fetched.get(query.queryHash);
  if ('data' in result) queryClient.setQueryData(query.queryKey, result.data);
  return result;
}

/**
 * React 18's Node stream sends its whole 2 KB buffer when a multi-byte character (say the
 * "–" in "Monday – Thursday") doesn't fit at the end, so the unused byte goes out as 0x00.
 * Real HTML never contains a zero byte and one can't occur inside a UTF-8 character, so
 * dropping them gives exactly the intended page. (Fixed in React 19.)
 */
const withoutNulBytes = (bytes) => (bytes.includes(0) ? Buffer.from(bytes.filter((b) => b !== 0)) : bytes);

function renderOnce(router, context, queryClient) {
  const helmetContext = {};
  const errors = [];
  return new Promise((resolve, reject) => {
    let timer;
    const chunks = [];
    const sink = new Writable({
      write(chunk, _encoding, done) {
        chunks.push(Buffer.from(chunk));
        done();
      },
    });
    sink.on('finish', () => resolve({ html: withoutNulBytes(Buffer.concat(chunks)).toString('utf8'), helmet: helmetContext.helmet, errors }));
    const stream = renderToPipeableStream(
      <StrictMode>
        <AppProviders queryClient={queryClient} helmetContext={helmetContext}>
          <StaticRouterProvider router={router} context={context} hydrate={false} />
        </AppProviders>
      </StrictMode>,
      {
        onAllReady() {
          clearTimeout(timer);
          stream.pipe(sink);
        },
        onShellError(error) {
          clearTimeout(timer);
          reject(error);
        },
        onError(error) {
          errors.push(error);
        },
      }
    );
    timer = setTimeout(() => stream.abort(new Error('Render timed out')), RENDER_TIMEOUT);
  });
}

/**
 * Draws one page. Resolves to { ok: true, html, head: { title, meta, link, script }, data } or { ok: false, reason }:
 * a page that can't be drawn cleanly is simply left to the browser, as before.
 */
export async function render(pathname) {
  const handler = createStaticHandler(routes, { future: FUTURE });
  const context = await handler.query(new Request(new URL(pathname, siteOrigin)));
  if (context instanceof Response) return { ok: false, reason: `answered ${context.status}` };
  if (context.statusCode !== 200) return { ok: false, reason: `status ${context.statusCode}` };
  if (context.matches.some((m) => m.route.path === '*')) return { ok: false, reason: 'not a page' };

  const router = createStaticRouter(handler.dataRoutes, context, { future: FUTURE });
  const queryClient = createQueryClient({ retry: false, staleTime: Infinity, gcTime: Infinity });
  const asked = new Set();
  let pass;

  for (let i = 0; i < MAX_PASSES; i++) {
    pass = await renderOnce(router, context, queryClient);
    if (pass.errors.length) return { ok: false, reason: String(pass.errors[0]?.message || pass.errors[0]) };
    const wanted = queryClient
      .getQueryCache()
      .getAll()
      .filter((q) => isPublic(q.queryKey) && !asked.has(q.queryHash) && q.state.status === 'pending' && isEnabled(q));
    if (!wanted.length) break;
    wanted.forEach((q) => asked.add(q.queryHash));
    const results = await Promise.all(wanted.map((q) => fill(queryClient, q)));
    const failed = results.find((r) => r.error);
    // A page drawn around a failed request would show its error state to everyone.
    if (failed) return { ok: false, reason: `data request failed: ${failed.error?.message || failed.error}` };
  }

  // The page's <title>, meta, canonical link and structured data, as react-helmet-async collected them.
  const { helmet } = pass;
  const head = Object.fromEntries(['title', 'meta', 'link', 'script'].map((part) => [part, helmet?.[part]?.toString() || '']));
  const queries = dehydrate(queryClient, { shouldDehydrateQuery: (q) => q.state.status === 'success' && isPublic(q.queryKey) });
  return { ok: true, html: pass.html, head, data: { path: pathname, origin: siteOrigin, queries } };
}
