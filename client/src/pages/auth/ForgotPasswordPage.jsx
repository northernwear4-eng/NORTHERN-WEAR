import { useNavigate } from 'react-router-dom';
import { Seo } from '@/components/layout/Seo';
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm';
import { AuthShell } from './AuthShell';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  return (
    <AuthShell eyebrow="It happens to everyone" title="Forgot your password?">
      <Seo title="Reset password" noindex />
      <ForgotPasswordForm onSwitch={() => navigate('/login')} />
    </AuthShell>
  );
}
