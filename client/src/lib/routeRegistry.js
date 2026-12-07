import { matchRoutes } from 'react-router-dom';
import { queryClient } from './queryClient';

let registered = null;
const warmed = new Set();

export const registerRoutes = (routes) => {
  registered = routes;
};

/**
 * Warms a route before the user clicks: downloads its code-split chunk and
 * runs its `handle.prefetch` (React Query) so the next page opens instantly.
 */
export function preloadRoute(to) {
  if (!registered || !to) return;
  const path = (typeof to === 'string' ? to : to.pathname || '').split(/[?#]/)[0];
  if (warmed.has(path)) return;
  warmed.add(path);
  const matches = matchRoutes(registered, path) || [];
  for (const { route, params } of matches) {
    route.lazy?.().catch(() => warmed.delete(path));
    route.handle?.prefetch?.({ params, queryClient });
  }
}
