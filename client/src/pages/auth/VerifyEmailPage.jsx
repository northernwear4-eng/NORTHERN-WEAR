import { useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, Loader2, MailWarning } from 'lucide-react';
import { authApi } from '@/lib/endpoints';
import { useAuthStore } from '@/stores/authStore';
import { useAuth } from '@/hooks/useAuth';
import { Seo } from '@/components/layout/Seo';
import { Button } from '@/components/ui/Button';
import f from '@/components/auth/forms.module.scss';
import { AuthShell } from './AuthShell';

export default function VerifyEmailPage() {
  const { token } = useParams();
  const { isAuthenticated } = useAuth();
  const started = useRef(false);
  const mutation = useMutation({
    mutationFn: () => authApi.verifyEmail(token),
    onSuccess: ({ user }) => {
      if (useAuthStore.getState().user?.id === user.id) useAuthStore.getState().setUser({ emailVerified: true });
    },
  });

  // Run once, even under StrictMode's double effects: tokens are single-use.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    mutation.mutate();
  }, [mutation]);

  return (
    <AuthShell title="Confirming your email">
      <Seo title="Confirm your email" noindex />
      <div className={f.success} role="status" aria-live="polite">
        {mutation.isPending || mutation.isIdle ? (
          <>
            <Loader2 size={32} style={{ animation: 'spin 0.8s linear infinite' }} aria-hidden="true" />
            <p className={f.successText}>One moment…</p>
          </>
        ) : mutation.isSuccess ? (
          <>
            <span className={f.successIcon}>
              <CheckCircle2 size={28} aria-hidden="true" />
            </span>
            <h2 className={f.successTitle}>You're confirmed</h2>
            <p className={f.successText}>Order updates, fitting reminders and receipts will come to this inbox.</p>
            <Button to={isAuthenticated ? '/account' : '/login'}>{isAuthenticated ? 'Go to my account' : 'Sign in'}</Button>
          </>
        ) : (
          <>
            <span className={f.successIcon} style={{ background: 'var(--color-danger-soft)', color: 'var(--color-danger)' }}>
              <MailWarning size={26} aria-hidden="true" />
            </span>
            <h2 className={f.successTitle}>This link has expired</h2>
            <p className={f.successText}>{mutation.error?.message} You can send a fresh link from your account settings.</p>
            <Button to={isAuthenticated ? '/account' : '/login'} variant="secondary">
              {isAuthenticated ? 'Go to my account' : 'Sign in'}
            </Button>
          </>
        )}
      </div>
    </AuthShell>
  );
}
