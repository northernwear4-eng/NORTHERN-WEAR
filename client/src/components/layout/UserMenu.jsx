import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, m as motion } from 'framer-motion';
import { Briefcase, LayoutDashboard, LogOut, Package, Ruler, Settings, User } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { useAuthModal } from '@/stores/authModalStore';
import { IconButton } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { firstName } from '@/lib/format';
import { dashboardLabel, isMember, isTeam, showsShop } from '@/lib/dashboards';
import { PrefetchLink } from './PrefetchLink';
import s from './UserMenu.module.scss';

/** Account button: opens the sign-in modal for guests, a menu for members. */
export function UserMenu() {
  const { user, isAuthenticated, logout } = useAuth();
  const openAuth = useAuthModal((st) => st.open);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!isAuthenticated) {
    return (
      <IconButton label="Sign in" onClick={() => openAuth({ view: 'login', toDashboard: true })}>
        <User />
      </IconButton>
    );
  }

  // Only the dashboards this person has: the team's console first, then their own account.
  const items = [
    ...(isTeam(user) ? [{ to: '/admin', label: dashboardLabel(user), icon: LayoutDashboard }] : []),
    ...(isMember(user)
      ? [
          { to: '/account', label: 'My account', icon: User },
          ...(user.roles.includes('applicant') ? [{ to: '/account/applications', label: 'Applications', icon: Briefcase }] : []),
          ...(showsShop(user)
            ? [
                { to: '/account/orders', label: 'Orders', icon: Package },
                { to: '/account/measurements', label: 'Measurements', icon: Ruler },
              ]
            : []),
        ]
      : []),
    { to: '/account/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className={s.wrap} ref={ref}>
      <button type="button" className={s.trigger} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu" aria-label="Account menu">
        <Avatar name={user.name} src={user.avatarUrl} size={30} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className={s.menu}
            role="menu"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
          >
            <div className={s.head}>
              <span className={s.hello}>Sannu, {firstName(user.name)}</span>
              <span className={s.email}>{user.email}</span>
            </div>
            {items.map(({ to, label, icon: Icon }) => (
              <PrefetchLink key={to} to={to} role="menuitem" className={s.item} onClick={() => setOpen(false)}>
                <Icon size={16} aria-hidden="true" /> {label}
              </PrefetchLink>
            ))}
            <button
              type="button"
              role="menuitem"
              className={s.item}
              onClick={async () => {
                setOpen(false);
                await logout();
                toast('You are signed out. Sai an jima!');
                navigate('/');
              }}
            >
              <LogOut size={16} aria-hidden="true" /> Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
