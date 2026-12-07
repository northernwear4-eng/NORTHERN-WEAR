import { lazy, Suspense, useEffect, useState } from 'react';
import { Outlet, ScrollRestoration } from 'react-router-dom';
import { useAuthModal } from '@/stores/authModalStore';
import { Toaster } from '@/components/ui/Toaster';
import { NavigationProgress } from './NavigationProgress';
import { TryOnSheet } from '@/components/tryon/TryOnSheet';
import { TryOnWatcher } from '@/components/tryon/TryOnWatcher';
import { CartDrawer } from '@/components/commerce/CartDrawer';
import { CommerceSync } from '@/components/commerce/CommerceSync';

const AuthModal = lazy(() => import('@/components/auth/AuthModal').then((mod) => ({ default: mod.AuthModal })));

/** Mounts the sign-in modal on first use and keeps it mounted, so it can animate closed. */
function AuthModalOnDemand() {
  const isOpen = useAuthModal((st) => st.isOpen);
  const [wanted, setWanted] = useState(isOpen);
  useEffect(() => {
    if (isOpen) setWanted(true);
  }, [isOpen]);
  return wanted ? (
    <Suspense fallback={null}>
      <AuthModal />
    </Suspense>
  ) : null;
}

export function RootLayout() {
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <NavigationProgress />
      <Outlet />
      <TryOnSheet />
      <TryOnWatcher />
      <CartDrawer />
      <CommerceSync />
      <AuthModalOnDemand />
      <Toaster />
      <ScrollRestoration getKey={(location) => location.pathname} />
    </>
  );
}
