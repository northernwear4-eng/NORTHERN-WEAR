import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import clsx from 'clsx';
import { Menu, ShoppingBag } from 'lucide-react';
import { mainNav } from '@/config/site';
import { Logo } from '@/components/brand/Logo';
import { Button, IconButton } from '@/components/ui/Button';
import { PrefetchLink, PrefetchNavLink } from './PrefetchLink';
import { UserMenu } from './UserMenu';
import { ThemeToggle } from './ThemeToggle';
import { MobileNav } from './MobileNav';
import { useCart, useCartDrawer } from '@/hooks/useCart';
import s from './SiteHeader.module.scss';

/**
 * Sticky header. On pages with a full-bleed hero (`overlay`), it starts
 * transparent with light text and turns solid once you scroll.
 */
export function SiteHeader({ overlay = false }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const { data: cart } = useCart();
  const showCart = useCartDrawer((st) => st.show);
  const count = cart?.itemCount || 0;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setMenuOpen(false), [pathname]);

  const transparent = overlay && !scrolled && !menuOpen;

  return (
    <>
      <header className={clsx(s.header, transparent ? s.transparent : s.solid, overlay && s.overlay)}>
        <div className={s.inner}>
          <div className={s.left}>
            <IconButton label="Open menu" className={s.menuBtn} onClick={() => setMenuOpen(true)} aria-expanded={menuOpen}>
              <Menu />
            </IconButton>
            <PrefetchLink to="/" className={s.logoLink}>
              <Logo />
              <span className="visually-hidden">, home</span>
            </PrefetchLink>
          </div>

          <nav className={s.nav} aria-label="Main">
            <ul>
              {mainNav.map((item) => (
                <li key={item.to}>
                  <PrefetchNavLink to={item.to} className={({ isActive }) => clsx(s.navLink, isActive && s.active)}>
                    {item.label}
                  </PrefetchNavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className={s.right}>
            <ThemeToggle className={s.hideSm} />
            <UserMenu />
            <a
              href="/cart"
              className={s.cart}
              aria-label={count ? `Shopping bag, ${count} item${count === 1 ? '' : 's'}` : 'Shopping bag'}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                e.preventDefault();
                showCart();
              }}
            >
              <ShoppingBag size={20} />
              {count > 0 && (
                <span className={s.cartCount} aria-hidden="true">
                  {count > 9 ? '9+' : count}
                </span>
              )}
            </a>
            <Button to="/book" size="sm" variant={transparent ? 'light' : 'secondary'} className={s.book}>
              Book a fitting
            </Button>
          </div>
        </div>
      </header>
      <MobileNav open={menuOpen} onClose={() => setMenuOpen(false)} />
    </>
  );
}
