import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { MailCheck } from 'lucide-react';
import { forgotPasswordSchema } from '@northwear/shared/schemas';
import { authApi } from '@/lib/endpoints';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import s from './forms.module.scss';

export function ForgotPasswordForm({ onSwitch }) {
  const [sentTo, setSentTo] = useState(null);
  const form = useForm({ resolver: zodResolver(forgotPasswordSchema), mode: 'onTouched' });
  const mutation = useMutation({
    mutationFn: ({ email }) => authApi.forgotPassword(email),
    onSuccess: (_d, { email }) => setSentTo(email),
    onError: (err) => form.setError('root', { message: err.message }),
  });

  if (sentTo) {
    return (
      <div className={s.success} role="status">
        <span className={s.successIcon}>
          <MailCheck size={26} aria-hidden="true" />
        </span>
        <h3 className={s.successTitle}>Check your inbox</h3>
        <p className={s.successText}>
          If an account exists for <strong>{sentTo}</strong>, a reset link is on its way. It expires in one hour. Don't forget to check spam.
        </p>
        <button type="button" className={s.textLink} onClick={() => onSwitch?.('login')}>
          Back to sign in
        </button>
      </div>
    );
  }

  return (
    <form className={s.form} onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
      <p className={s.successText}>Enter the email you signed up with and we'll send you a link to choose a new password.</p>
      {form.formState.errors.root && (
        <p className={s.formError} role="alert">
          {form.formState.errors.root.message}
        </p>
      )}
      <Input label="Email" type="email" autoComplete="email" data-autofocus error={form.formState.errors.email?.message} {...form.register('email')} />
      <Button type="submit" size="lg" fullWidth loading={mutation.isPending}>
        Send reset link
      </Button>
      <p className={s.switch}>
        Remembered it?{' '}
        <button type="button" className={s.textLink} onClick={() => onSwitch?.('login')}>
          Sign in
        </button>
      </p>
    </form>
  );
}
