import { m as motion } from 'framer-motion';
import { ArrowRight, MessageCircle } from 'lucide-react';
import { mainNav, whatsappLink } from '@/config/site';
import { useSite } from '@/hooks/useSite';
import { openLabel } from '@/lib/hours';
import { Drawer } from '@/components/ui/Drawer';
import { Logo } from '@/components/brand/Logo';
import { useAuth } from '@/hooks/useAuth';
import { useAuthModal } from '@/stores/authModalStore';
import { dashboardLabel, isMember, isTeam } from '@/lib/dashboards';
import { PrefetchLink } from './PrefetchLink';
import { ThemeToggle } from './ThemeToggle';
import s from './MobileNav.module.scss';

export function MobileNav({ open, onClose }) {
  const site = useSite();
  const { isAuthenticated, user } = useAuth();
  const openAuth = useAuthModal((st) => st.open);

  return (
    <Drawer open={open} onClose={onClose} side="left" width={400} title={<Logo compact />}>
      <nav aria-label="Mobile" className={s.nav}>
        <ul className={s.primary}>
          {mainNav.map((item, i) => (
            <motion.li key={item.to} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 + i * 0.035, duration: 0.25 }}>
              <PrefetchLink to={item.to} className={s.link} onClick={onClose}>
                {item.label}
                <ArrowRight size={18} aria-hidden="true" />
              </PrefetchLink>
            </motion.li>
          ))}
        </ul>

        <div className={s.secondary}>
          <PrefetchLink to="/book" className={s.book} onClick={onClose}>
            Book a fitting
          </PrefetchLink>
          {isAuthenticated ? (
            <>
              {isTeam(user) && (
                <PrefetchLink to="/admin" onClick={onClose}>
                  {dashboardLabel(user)}
                </PrefetchLink>
              )}
              {isMember(user) && (
                <PrefetchLink to="/account" onClick={onClose}>
                  My account ({user.name.split(' ')[0]})
                </PrefetchLink>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                openAuth({ view: 'login', toDashboard: true });
              }}
            >
              Sign in or create an account
            </button>
          )}
          <PrefetchLink to="/faq" onClick={onClose}>Help & FAQ</PrefetchLink>
        </div>

        <div className={s.footer}>
          <a href={whatsappLink()} target="_blank" rel="noreferrer" className={s.whatsapp}>
            <MessageCircle size={18} aria-hidden="true" /> Chat with us on WhatsApp
          </a>
          <div className={s.row}>
            <span className={s.meta}>
              {site.city} · {openLabel(site.rawHours) || site.hours[0][1]}
            </span>
            <ThemeToggle />
          </div>
        </div>
      </nav>
    </Drawer>
  );
}
