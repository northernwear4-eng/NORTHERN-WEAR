import { Logo } from '@/components/brand/Logo';
import s from './misc.module.scss';

/** Shown for a split second on the very first load while the first page chunk arrives. */
export function PageFallback() {
  return (
    <div className={s.fallback} aria-busy="true" aria-label="Loading North Wear">
      <Logo />
      <span className={s.thread} aria-hidden="true" />
    </div>
  );
}
