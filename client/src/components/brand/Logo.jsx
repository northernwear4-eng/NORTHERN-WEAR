import clsx from 'clsx';
import s from './Logo.module.scss';

/** North Wear wordmark with a needle-and-thread "N" monogram. */
export function Logo({ compact = false, className }) {
  return (
    <span className={clsx(s.logo, compact && s.compact, className)}>
      <svg className={s.mark} viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="18.5" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.5" />
        <path d="M13 28V12l14 16V12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M27 9.5v3" stroke="var(--logo-accent, #B8955A)" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="27" cy="7.6" r="1.1" fill="none" stroke="var(--logo-accent, #B8955A)" strokeWidth="1" />
      </svg>
      <span className={s.word}>
        <span className={s.name}>North Wear</span>
        {!compact && <span className={s.sub}>Bespoke · Arewa</span>}
      </span>
    </span>
  );
}
