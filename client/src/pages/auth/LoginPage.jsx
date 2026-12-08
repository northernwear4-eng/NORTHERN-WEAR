import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Seo } from '@/components/layout/Seo';
import { LoginForm } from '@/components/auth/LoginForm';
import { firstName } from '@/lib/format';
import { AuthShell } from './AuthShell';
import { useAuthRedirect } from './useAuthRedirect';

export default function LoginPage() {
  const navigate = useNavigate();
  const { go } = useAuthRedirect();
  return (
    <AuthShell eyebrow="Sannu da zuwa" title="Sign in" intro="Pick up where you left off: your orders, measurements, try-ons and classes.">
      <Seo title="Sign in" noindex />
      <LoginForm
        onSuccess={(user) => {
          toast.success(`Welcome back, ${firstName(user.name)}.`);
          go(user);
        }}
        onSwitch={(view) => navigate(view === 'register' ? '/register' : '/forgot-password')}
      />
    </AuthShell>
  );
}
