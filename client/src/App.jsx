import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from 'react-helmet-async';
import { LazyMotion, MotionConfig } from 'framer-motion';
import { queryClient as browserQueryClient } from '@/lib/queryClient';
import { refreshSession } from '@/lib/api';
import { useAuthStore, hasSessionHint, listenForAuthBroadcasts } from '@/stores/authStore';
import { PageFallback } from '@/pages/misc/PageFallback';

// The animation engine loads after first paint; until then components render in their final state.
const motionFeatures = () => import('@/lib/motionFeatures').then((mod) => mod.default);

/**
 * Everything a page needs around it. The browser (App, below) and the build-time
 * prerender (entry-server.jsx) wrap pages in exactly this, so the HTML React attaches
 * to on a prerendered page is the HTML it would have drawn itself.
 */
export function AppProviders({ queryClient, helmetContext, children }) {
  return (
    <HelmetProvider context={helmetContext}>
      <QueryClientProvider client={queryClient}>
        <LazyMotion features={motionFeatures} strict>
          <MotionConfig reducedMotion="user">{children}</MotionConfig>
        </LazyMotion>
      </QueryClientProvider>
    </HelmetProvider>
  );
}

/**
 * Restores the session once on load (silent refresh via the httpOnly cookie).
 * Public pages render immediately: we never block the site on auth.
 */
function useSessionBootstrap() {
  useEffect(() => {
    const store = useAuthStore.getState();
    if (store.status !== 'idle') return;
    if (!hasSessionHint()) return store.setStatus('guest');
    store.setStatus('checking');
    refreshSession().catch(() => {
      /* cookie expired: we're simply a guest now */
    });
  }, []);

  useEffect(() => listenForAuthBroadcasts(() => refreshSession().catch(() => {})), []);
}

/** `onLive` runs once the whole page has been drawn or attached to (see main.jsx). */
export function App({ router, queryClient = browserQueryClient, onLive }) {
  useSessionBootstrap();
  useEffect(() => {
    onLive?.();
  }, [onLive]);
  return (
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} fallbackElement={<PageFallback />} future={{ v7_startTransition: true }} />
    </AppProviders>
  );
}
