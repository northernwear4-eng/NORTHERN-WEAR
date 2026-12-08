import { Outlet } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import clsx from 'clsx';
import { Award, Briefcase, CalendarClock, GraduationCap, Heart, LayoutGrid, Package, Ruler, Scissors, Settings, Sparkles } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { firstName, greeting } from '@/lib/format';
import { dashboardFor, dashboardLabel, isTeam, MEMBER_ROLES } from '@/lib/dashboards';
import { PrefetchNavLink } from './PrefetchLink';
import s from './AccountLayout.module.scss';

/** `roles`: who sees the item (matches the route guards in routes.jsx). No roles = everyone. */
const NAV = [
  { to: '/account', label: 'Overview', icon: LayoutGrid, end: true, roles: MEMBER_ROLES },
  { to: '/account/orders', label: 'Orders', icon: Package, roles: MEMBER_ROLES },
  { to: '/account/measurements', label: 'Measurements', icon: Ruler, roles: MEMBER_ROLES },
  { to: '/account/saved-designs', label: 'Saved designs', icon: Scissors, roles: MEMBER_ROLES },
  { to: '/account/wishlist', label: 'Wishlist', icon: Heart, roles: MEMBER_ROLES },
  { to: '/account/appointments', label: 'Appointments', icon: CalendarClock, roles: MEMBER_ROLES },
  { to: '/account/try-ons', label: 'My try-ons', icon: Sparkles, roles: MEMBER_ROLES },
  { to: '/account/learning', label: 'Learning', icon: GraduationCap, roles: ['student'] },
  { to: '/account/certificates', label: 'Certificates', icon: Award, roles: ['student'] },
  { to: '/account/applications', label: 'Applications', icon: Briefcase, roles: ['applicant'] },
  { to: '/account/settings', label: 'Settings', icon: Settings },
];

export function AccountLayout() {
  const { user, hasRole } = useAuth();
  const nav = NAV.filter((item) => !item.roles || hasRole(...item.roles));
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
            {nav.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <PrefetchNavLink to={to} end={end} className={({ isActive }) => clsx(s.link, isActive && s.active)}>
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                </PrefetchNavLink>
              </li>
            ))}
            {/* The team work in the admin console: a way back from their settings. */}
            {isTeam(user) && (
              <li>
                <PrefetchNavLink to={dashboardFor(user)} className={s.link}>
                  <ArrowRight size={18} aria-hidden="true" />
                  <span>{dashboardLabel(user)}</span>
                </PrefetchNavLink>
              </li>
            )}
          </ul>
        </nav>
        <div className={s.content}>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
