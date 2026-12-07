import { createBrowserRouter } from 'react-router-dom';
import { routes } from './routes';

/** Opt in to React Router v7 behaviour now, so the eventual upgrade changes nothing. */
export const ROUTER_FUTURE = { v7_relativeSplatPath: true, v7_fetcherPersist: true, v7_normalizeFormMethod: true, v7_skipActionErrorRevalidation: true };

/**
 * The router for the browser, created in main.jsx once the first page's code is ready.
 * `prerendered` says the page on screen came as finished HTML: the router then leaves the
 * scroll position alone at start-up, so someone who began scrolling before the JavaScript
 * arrived isn't thrown back to the top.
 */
export const createAppRouter = ({ prerendered = false } = {}) =>
  createBrowserRouter(routes, {
    future: ROUTER_FUTURE,
    ...(prerendered ? { hydrationData: { loaderData: {}, actionData: null, errors: null } } : {}),
  });
