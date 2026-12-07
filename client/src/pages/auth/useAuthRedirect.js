import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

/** Where to go after signing in: the page that sent us here, ?next=, or the account. */
export function useAuthRedirect() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const params = new URLSearchParams(location.search);
  const from = location.state?.from;
  const next = params.get('next');
  const target = from ? `${from.pathname}${from.search || ''}${from.hash || ''}` : next?.startsWith('/') && !next.startsWith('//') ? next : '/account';

  // Already signed in? Don't show the form.
  useEffect(() => {
    if (isAuthenticated) navigate(target, { replace: true });
  }, [isAuthenticated, navigate, target]);

  return { target, go: () => navigate(target, { replace: true }) };
}
