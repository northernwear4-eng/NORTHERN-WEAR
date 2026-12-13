import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import {
  Award,
  BookOpen,
  Briefcase,
  CalendarDays,
  Camera,
  ChevronsLeft,
  CreditCard,
  ExternalLink,
  FileText,
  GraduationCap,
  Kanban,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Palette,
  Settings,
  Shirt,
  Sparkles,
  Star,
  Store,
  Tags,
  UserCog,
  UserPlus,
  Users,
  Users2,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useAdminUi } from '@/stores/uiStore';
import { Avatar } from '@/components/ui/Avatar';
import { Drawer } from '@/components/ui/Drawer';
import { IconButton } from '@/components/ui/Button';
import { Logo } from '@/components/brand/Logo';
import { PrefetchLink, PrefetchNavLink } from './PrefetchLink';
import { ThemeToggle } from './ThemeToggle';
import { GlobalSearch, NotificationsBell } from './AdminDesk';
import s from './AdminLayout.module.scss';

/** Sidebar groups. `roles` limits who sees an item: admins see everything. */
const GROUPS = [
  {
    label: null,
    items: [
      {
        to: '/admin',
        label: 'Dashboard',
        icon: LayoutDashboard,
        end: true,
        roles: ['admin', 'staff', 'tutor'],
      },
    ],
  },
  {
    label: 'Commerce',
    items: [
      { to: '/admin/orders', label: 'Orders', icon: Package, roles: ['admin', 'staff'] },
      { to: '/admin/your-styles', label: 'Own styles', icon: Camera, roles: ['admin', 'staff'] },
      {
        to: '/admin/appointments',
        label: 'Appointments',
        icon: CalendarDays,
        roles: ['admin', 'staff'],
      },
      { to: '/admin/customers', label: 'Customers', icon: Users, roles: ['admin', 'staff'] },
      { to: '/admin/reviews', label: 'Reviews', icon: Star, roles: ['admin', 'staff'] },
      { to: '/admin/payments', label: 'Payments', icon: CreditCard, roles: ['admin'] },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      { to: '/admin/styles', label: 'Styles', icon: Shirt, roles: ['admin', 'staff'] },
      { to: '/admin/fabrics', label: 'Fabrics', icon: Palette, roles: ['admin', 'staff'] },
      { to: '/admin/collections', label: 'Collections', icon: Layers, roles: ['admin', 'staff'] },
      {
        to: '/admin/try-on-assets',
        label: 'Try-on assets',
        icon: Sparkles,
        roles: ['admin', 'staff'],
      },
    ],
  },
  {
    label: 'Market',
    items: [
      { to: '/admin/market', label: 'Products', icon: Store, roles: ['admin', 'staff'] },
      {
        to: '/admin/market-categories',
        label: 'Categories',
        icon: Tags,
        roles: ['admin', 'staff'],
      },
    ],
  },
  {
    label: 'Academy',
    items: [
      { to: '/admin/programmes', label: 'Programmes', icon: BookOpen, roles: ['admin'] },
      { to: '/admin/cohorts', label: 'Cohorts', icon: GraduationCap, roles: ['admin', 'tutor'] },
      { to: '/admin/grading', label: 'Grading', icon: FileText, roles: ['admin', 'tutor'] },
      { to: '/admin/enrolments', label: 'Enrolments', icon: UserPlus, roles: ['admin'] },
      { to: '/admin/certificates', label: 'Certificates', icon: Award, roles: ['admin'] },
    ],
  },
  {
    label: 'People',
    items: [
      { to: '/admin/applicants', label: 'Applicants', icon: Kanban, roles: ['admin'] },
      { to: '/admin/jobs', label: 'Jobs', icon: Briefcase, roles: ['admin'] },
      { to: '/admin/staff', label: 'Staff', icon: Users2, roles: ['admin'] },
      { to: '/admin/users', label: 'Users & roles', icon: UserCog, roles: ['admin'] },
    ],
  },
  {
    label: 'Site',
    items: [
      { to: '/admin/content', label: 'Content', icon: FileText, roles: ['admin'] },
      { to: '/admin/settings', label: 'Settings', icon: Settings, roles: ['admin'] },
    ],
  },
];

function SidebarNav({ collapsed, hasRole, onNavigate }) {
  return (
    <nav className={s.nav} aria-label="Admin">
      {GROUPS.map((g, gi) => {
        const items = g.items.filter((i) => hasRole('admin') || hasRole(...i.roles));
        if (!items.length) return null;
        return (
          <div key={gi} className={s.group}>
            {g.label && <p className={s.groupLabel}>{collapsed ? '·' : g.label}</p>}
            <ul>
              {items.map(({ to, label, icon: Icon, end }) => (
                <li key={to}>
                  <PrefetchNavLink
                    to={to}
                    end={end}
                    className={({ isActive }) => clsx(s.link, isActive && s.active)}
                    title={collapsed ? label : undefined}
                    onClick={onNavigate}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span className={s.linkLabel}>{label}</span>
                  </PrefetchNavLink>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

export function AdminLayout() {
  const { user, hasRole, logout } = useAuth();
  const { collapsed, toggle } = useAdminUi();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => setMobileOpen(false), [pathname]);

  return (
    <div className={clsx(s.shell, collapsed && s.collapsed)}>
      <a href="#admin-main" className="skip-link">
        Skip to content
      </a>
      <aside className={s.sidebar}>
        <div className={s.brand}>
          <PrefetchLink to="/admin" className={s.brandLink}>
            <Logo compact />
            <span className="visually-hidden">, admin dashboard</span>
          </PrefetchLink>
        </div>
        <SidebarNav collapsed={collapsed} hasRole={hasRole} />
        <button
          type="button"
          className={s.collapse}
          onClick={toggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : undefined}
        >
          <ChevronsLeft size={18} />
          <span className={s.linkLabel}>Collapse</span>
        </button>
      </aside>

      <Drawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        side="left"
        width={300}
        title={<Logo compact />}
      >
        <SidebarNav collapsed={false} hasRole={hasRole} onNavigate={() => setMobileOpen(false)} />
        {/* On phones these live here rather than in the top bar, which keeps its room for search. */}
        <div className={s.drawerFoot}>
          <PrefetchLink to="/" className={s.viewSite} onClick={() => setMobileOpen(false)}>
            <ExternalLink size={16} aria-hidden="true" /> <span>View site</span>
          </PrefetchLink>
          <ThemeToggle />
        </div>
      </Drawer>

      <div className={s.main}>
        <header className={s.topbar}>
          <IconButton
            label="Open navigation"
            className={s.mobileMenu}
            onClick={() => setMobileOpen(true)}
          >
            <Menu />
          </IconButton>
          <GlobalSearch />
          <div className={s.actions}>
            <ThemeToggle className={s.wideOnly} />
            <NotificationsBell />
            <PrefetchLink to="/" className={`${s.viewSite} ${s.wideOnly}`} title="View site">
              <ExternalLink size={16} aria-hidden="true" /> <span>View site</span>
            </PrefetchLink>
            <button type="button" className={s.me} onClick={logout} title="Sign out">
              <Avatar name={user?.name} size={30} />
              <LogOut size={16} aria-label="Sign out" />
            </button>
          </div>
        </header>
        <main id="admin-main" className={s.content} tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
