import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Seo } from '@/components/layout/Seo';
import { RegisterForm } from '@/components/auth/RegisterForm';
import { firstName } from '@/lib/format';
import { AuthShell } from './AuthShell';
import { useAuthRedirect } from './useAuthRedirect';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { go } = useAuthRedirect();
  return (
    <AuthShell eyebrow="Barka da zuwa" title="Create your account" intro="Save your measurements once and reorder in a tap. Track every garment from cutting to delivery.">
      <Seo title="Create an account" noindex />
      <RegisterForm
        onSuccess={(user) => {
          toast.success(`Barka da zuwa, ${firstName(user.name)}! We've sent a link to confirm your email.`);
          go(user);
        }}
        onSwitch={() => navigate('/login')}
      />
    </AuthShell>
  );
}
