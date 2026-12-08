import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { useAuthStore } from '@/stores/authStore';
import { authApi } from '@/lib/endpoints';
import { dashboardFor } from '@/lib/dashboards';
import { Skeleton } from '@/components/ui/Skeleton';
import ForbiddenPage from '@/pages/misc/ForbiddenPage';
import s from './Guards.module.scss';

function SessionSkeleton() {
  return (
    <div className={s.skeleton} aria-busy="true" aria-label="Loading your account">
      <Skeleton width={160} height={14} />
      <Skeleton width="min(420px, 80%)" height={44} />
      <div className={s.grid}>
        <Skeleton height={220} radius={12} />
        <Skeleton height={220} radius={12} />
      </div>
    </div>
  );
}

/** Pages that need an account. Guests go to /login and come back here afterwards. */
export function RequireAuth({ children }) {
  const { isAuthenticated, isChecking } = useAuth();
  const location = useLocation();
  if (isChecking) return <SessionSkeleton />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  return children ?? <Outlet />;
}

/**
 * Roles change on the server (applying for a job, paying for a course, being
 * hired), so before turning someone away we re-read their account once.
 * Returns true while that check is running.
 */
function useRoleRecheck(needed) {
  const location = useLocation();
  const userId = useAuthStore((st) => st.user?.id);
  const key = `${userId}:${location.pathname}`;
  const [checked, setChecked] = useState(null);

  useEffect(() => {
    if (!needed || checked === key) return;
    let live = true;
    authApi
      .me()
      .then(({ user }) => live && user && useAuthStore.getState().setUser(user))
      .catch(() => {})
      .finally(() => live && setChecked(key));
    return () => {
      live = false;
    };
  }, [needed, key, checked]);

  return needed && checked !== key;
}

/** Someone on a page that isn't theirs: take them to their own dashboard, and say why. */
function ToOwnDashboard() {
  const { user } = useAuth();
  const location = useLocation();
  const to = dashboardFor(user);
  useEffect(() => {
    if (to !== location.pathname) toast("That page isn't part of your dashboard, so we've brought you to yours.", { id: 'wrong-dashboard' });
  }, [to, location.pathname]);
  // Never loop: an account with no usable role at all gets a plain "no access" page.
  if (to === location.pathname) return <ForbiddenPage />;
  return <Navigate to={to} replace />;
}

/** Pages limited to certain roles. Everyone else is taken to their own dashboard. */
export function RequireRole({ roles, children }) {
  const { isAuthenticated, isChecking, hasRole } = useAuth();
  const location = useLocation();
  const allowed = isAuthenticated && hasRole(...roles);
  const rechecking = useRoleRecheck(isAuthenticated && !allowed);
  if (isChecking || rechecking) return <SessionSkeleton />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!allowed) return <ToOwnDashboard />;
  return children ?? <Outlet />;
}
