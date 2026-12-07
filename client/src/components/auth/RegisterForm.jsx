import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { registerSchema } from '@northwear/shared/schemas';
import { authApi } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PasswordStrength } from './PasswordStrength';
import s from './forms.module.scss';

export function RegisterForm({ onSuccess, onSwitch }) {
  const form = useForm({ resolver: zodResolver(registerSchema), mode: 'onTouched', defaultValues: { name: '', email: '', phone: '', password: '' } });
  const { register, handleSubmit, formState, setError, watch } = form;

  const mutation = useMutation({
    mutationFn: authApi.register,
    onSuccess: ({ user, accessToken }) => {
      useAuthStore.getState().setSession(user, accessToken, { broadcast: true });
      onSuccess?.(user, { isNew: true });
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
      <Input label="Full name" autoComplete="name" data-autofocus error={formState.errors.name?.message} {...register('name')} />
      <Input label="Email" type="email" autoComplete="email" inputMode="email" error={formState.errors.email?.message} {...register('email')} />
      <Input
        label="Phone"
        optional
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        placeholder="0803 123 4567"
        hint="For fitting reminders by SMS or WhatsApp."
        error={formState.errors.phone?.message}
        {...register('phone')}
      />
      <Input label="Password" type="password" autoComplete="new-password" hint="At least 8 characters, with a number." error={formState.errors.password?.message} {...register('password')} />
      <PasswordStrength value={watch('password')} />
      <Button type="submit" size="lg" fullWidth loading={mutation.isPending}>
        Create my account
      </Button>
      <p className={s.fine}>By creating an account you agree to our terms and privacy policy. We never share your details.</p>
      <p className={s.switch}>
        Already have an account?{' '}
        <button type="button" className={s.textLink} onClick={() => onSwitch?.('login')}>
          Sign in
        </button>
      </p>
    </form>
  );
}
