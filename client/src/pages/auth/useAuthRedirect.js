import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useAuthStore } from '@/stores/authStore';
import { dashboardFor, isMember, isTeam } from '@/lib/dashboards';

/** Would this person be allowed on that page? Only dashboards are restricted. */
function fits(user, path) {
  if (path.startsWith('/admin')) return isTeam(user);
  if (path.startsWith('/account') && !path.startsWith('/account/settings')) return isMember(user);
  return true;
}

/**
 * Where to go after signing in: straight to the person's dashboard, unless
 * they were sent here from a page they asked for (a private link, an email's
 * ?next=) that is theirs to see.
 */
export function useAuthRedirect() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const params = new URLSearchParams(location.search);
  const from = location.state?.from;
  const next = params.get('next');
  const asked = from ? `${from.pathname}${from.search || ''}${from.hash || ''}` : next?.startsWith('/') && !next.startsWith('//') ? next : null;
  const targetFor = (u) => (asked && fits(u, asked) ? asked : dashboardFor(u));

  // Already signed in (or just signed in)? Don't show the form.
  useEffect(() => {
    if (isAuthenticated) navigate(targetFor(user), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  return { go: (u) => navigate(targetFor(u || useAuthStore.getState().user), { replace: true }) };
}
