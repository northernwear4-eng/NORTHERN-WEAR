import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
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

/** Pages limited to certain roles (admin, staff, tutor). */
export function RequireRole({ roles, children }) {
  const { isAuthenticated, isChecking, hasRole } = useAuth();
  const location = useLocation();
  if (isChecking) return <SessionSkeleton />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!hasRole(...roles)) return <ForbiddenPage />;
  return children ?? <Outlet />;
}
