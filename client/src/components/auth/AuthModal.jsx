import { AnimatePresence, m as motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuthModal } from '@/stores/authModalStore';
import { Modal } from '@/components/ui/Modal';
import { firstName } from '@/lib/format';
import { dashboardFor } from '@/lib/dashboards';
import { LoginForm } from './LoginForm';
import { RegisterForm } from './RegisterForm';
import { ForgotPasswordForm } from './ForgotPasswordForm';

const TITLES = {
  login: 'Welcome back',
  register: 'Create your account',
  forgot: 'Reset your password',
};

/**
 * The sign-in modal. Opened for an action, it never navigates: when it closes
 * after success the user is exactly where they were, and that action runs.
 * Opened from the header ("Sign in"), it goes straight to their dashboard.
 */
export function AuthModal() {
  const { isOpen, view, reason, toDashboard, close, setView, complete } = useAuthModal();
  const navigate = useNavigate();

  const onSuccess = (user, { isNew } = {}) => {
    toast.success(isNew ? `Barka da zuwa, ${firstName(user.name)}! Your account is ready.` : `Welcome back, ${firstName(user.name)}.`);
    complete(user);
    if (toDashboard) navigate(dashboardFor(user));
  };

  return (
    <Modal open={isOpen} onClose={close} title={TITLES[view]} description={view !== 'forgot' ? reason : undefined} size="sm">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={view} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }}>
          {view === 'login' && <LoginForm onSuccess={onSuccess} onSwitch={setView} />}
          {view === 'register' && <RegisterForm onSuccess={onSuccess} onSwitch={setView} />}
          {view === 'forgot' && <ForgotPasswordForm onSwitch={setView} />}
        </motion.div>
      </AnimatePresence>
    </Modal>
  );
}
