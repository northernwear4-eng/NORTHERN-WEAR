import { QueryClient } from '@tanstack/react-query';

export const QUERY_DEFAULTS = {
  queries: {
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    // Retry network blips and 5xx, never client errors.
    retry: (count, err) => (err?.status && err.status < 500 ? false : count < 2),
  },
  mutations: { retry: false },
};

/** A fresh cache with the site's defaults: the prerender makes one per page. */
export const createQueryClient = (queries = {}) => new QueryClient({ defaultOptions: { ...QUERY_DEFAULTS, queries: { ...QUERY_DEFAULTS.queries, ...queries } } });

/** The browser's one cache, shared by every page. */
export const queryClient = createQueryClient();
