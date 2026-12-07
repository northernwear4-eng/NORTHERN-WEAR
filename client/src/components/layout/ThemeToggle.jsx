import clsx from 'clsx';
import { Moon, Sun } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { useThemeStore } from '@/stores/uiStore';
import { useHydrated } from '@/hooks/useHydrated';
import s from './ThemeToggle.module.scss';

/**
 * Light / dark switch. The icon follows <html data-theme>, which the inline script in
 * index.html sets before the first paint, so it's right even in prerendered HTML.
 * The spoken label needs the saved theme, so it's exact from the moment the page is live.
 */
export function ThemeToggle({ className }) {
  const { theme, toggle } = useThemeStore();
  const hydrated = useHydrated();
  const label = !hydrated ? 'Switch between light and dark' : theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  return (
    <IconButton label={label} onClick={toggle} className={clsx(s.toggle, className)}>
      <Sun className={s.sun} aria-hidden="true" />
      <Moon className={s.moon} aria-hidden="true" />
    </IconButton>
  );
}
