import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { loginSchema } from '@northwear/shared/schemas';
import { authApi } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import s from './forms.module.scss';

export function LoginForm({ onSuccess, onSwitch, defaultEmail = '' }) {
  const form = useForm({ resolver: zodResolver(loginSchema), mode: 'onTouched', defaultValues: { email: defaultEmail, password: '' } });
  const { register, handleSubmit, formState, setError } = form;

  const mutation = useMutation({
    mutationFn: authApi.login,
    onSuccess: ({ user, accessToken }) => {
      useAuthStore.getState().setSession(user, accessToken, { broadcast: true });
      onSuccess?.(user);
    },
    onError: (err) => {
      if (!applyServerErrors(err, setError)) setError('root', { message: err.message });
    },
  });

  return (
    <form className={s.form} onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
      {formState.errors.root && (
        <p className={s.formError} role="alert">
          {formState.errors.root.message}
        </p>
      )}
      <Input label="Email" type="email" autoComplete="email" inputMode="email" data-autofocus error={formState.errors.email?.message} {...register('email')} />
      <Input label="Password" type="password" autoComplete="current-password" error={formState.errors.password?.message} {...register('password')} />
      <div className={s.row}>
        <span />
        <button type="button" className={s.textLink} onClick={() => onSwitch?.('forgot')}>
          Forgot your password?
        </button>
      </div>
      <Button type="submit" size="lg" fullWidth loading={mutation.isPending}>
        Sign in
      </Button>
      <p className={s.switch}>
        New to North Wear?{' '}
        <button type="button" className={s.textLink} onClick={() => onSwitch?.('register')}>
          Create an account
        </button>
      </p>
    </form>
  );
}
