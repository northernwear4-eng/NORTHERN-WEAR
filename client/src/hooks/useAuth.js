import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/authStore';
import { useAuthModal } from '@/stores/authModalStore';
import { authApi } from '@/lib/endpoints';

export function useAuth() {
  const user = useAuthStore((s) => s.user);
  const status = useAuthStore((s) => s.status);
  const queryClient = useQueryClient();

  const hasRole = useCallback((...roles) => !!user?.roles?.some((r) => roles.includes(r)), [user]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      useAuthStore.getState().clearSession({ broadcast: true });
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'public' });
    }
  }, [queryClient]);

  return {
    user,
    status,
    isAuthenticated: status === 'authenticated',
    isChecking: status === 'idle' || status === 'checking',
    hasRole,
    logout,
  };
}

/**
 * Wrap any action that needs an account:
 *   const requireAuth = useRequireAuth();
 *   onClick={() => requireAuth(() => saveDesign(), { reason: 'Sign in to save this design' })}
 * Guests see the sign-in modal; after signing in the action runs, and the page
 * (and any form state) is exactly as they left it.
 */
export function useRequireAuth() {
  const open = useAuthModal((s) => s.open);
  return useCallback(
    (action, { reason, view = 'login' } = {}) => {
      const { status, user } = useAuthStore.getState();
      if (status === 'authenticated') return action(user);
      open({ view, reason, onSuccess: action });
    },
    [open]
  );
}
