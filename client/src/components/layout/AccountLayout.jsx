import { Outlet } from 'react-router-dom';
import clsx from 'clsx';
import { Award, Briefcase, CalendarClock, GraduationCap, Heart, LayoutGrid, Package, Ruler, Scissors, Settings, Sparkles } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { firstName, greeting } from '@/lib/format';
import { PrefetchNavLink } from './PrefetchLink';
import s from './AccountLayout.module.scss';

const NAV = [
  { to: '/account', label: 'Overview', icon: LayoutGrid, end: true },
  { to: '/account/orders', label: 'Orders', icon: Package },
  { to: '/account/measurements', label: 'Measurements', icon: Ruler },
  { to: '/account/saved-designs', label: 'Saved designs', icon: Scissors },
  { to: '/account/wishlist', label: 'Wishlist', icon: Heart },
  { to: '/account/appointments', label: 'Appointments', icon: CalendarClock },
  { to: '/account/try-ons', label: 'My try-ons', icon: Sparkles },
  { to: '/account/learning', label: 'Learning', icon: GraduationCap },
  { to: '/account/certificates', label: 'Certificates', icon: Award },
  { to: '/account/applications', label: 'Applications', icon: Briefcase },
  { to: '/account/settings', label: 'Settings', icon: Settings },
];

export function AccountLayout() {
  const { user } = useAuth();
  return (
    <div className={s.wrap}>
      <header className={s.head}>
        <p className={s.eyebrow}>Your account</p>
        <h1 className={s.title}>
          {greeting()}, {firstName(user?.name)}.
        </h1>
      </header>
      <div className={s.grid}>
        <nav className={s.nav} aria-label="Account">
          <ul>
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <PrefetchNavLink to={to} end={end} className={({ isActive }) => clsx(s.link, isActive && s.active)}>
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                </PrefetchNavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className={s.content}>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
