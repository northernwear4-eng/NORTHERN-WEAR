import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { toast } from 'sonner';
import { password } from '@northwear/shared/schemas';
import { authApi } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { useAuthStore } from '@/stores/authStore';
import { Seo } from '@/components/layout/Seo';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PasswordStrength } from '@/components/auth/PasswordStrength';
import f from '@/components/auth/forms.module.scss';
import { AuthShell } from './AuthShell';

const schema = z
  .object({ password, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: "The two passwords don't match" });

export default function ResetPasswordPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const form = useForm({ resolver: zodResolver(schema), mode: 'onTouched' });
  const mutation = useMutation({
    mutationFn: ({ password: pw }) => authApi.resetPassword({ token, password: pw }),
    onSuccess: ({ user, accessToken }) => {
      useAuthStore.getState().setSession(user, accessToken, { broadcast: true });
      toast.success('Password updated. You are signed in, and other devices have been signed out.');
      navigate('/account', { replace: true });
    },
    onError: (err) => {
      if (!applyServerErrors(err, form.setError)) form.setError('root', { message: err.message });
    },
  });

  return (
    <AuthShell eyebrow="Almost there" title="Choose a new password" intro="Pick something you haven't used here before.">
      <Seo title="Choose a new password" noindex />
      <form className={f.form} onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
        {form.formState.errors.root && (
          <p className={f.formError} role="alert">
            {form.formState.errors.root.message}{' '}
            <button type="button" className={f.textLink} onClick={() => navigate('/forgot-password')}>
              Request a new link
            </button>
          </p>
        )}
        <Input label="New password" type="password" autoComplete="new-password" data-autofocus error={form.formState.errors.password?.message} {...form.register('password')} />
        <PasswordStrength value={form.watch('password')} />
        <Input label="Confirm new password" type="password" autoComplete="new-password" error={form.formState.errors.confirmPassword?.message} {...form.register('confirmPassword')} />
        <Button type="submit" size="lg" fullWidth loading={mutation.isPending}>
          Save and sign in
        </Button>
      </form>
    </AuthShell>
  );
}
