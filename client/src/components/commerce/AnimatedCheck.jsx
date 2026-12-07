import { m as motion } from 'framer-motion';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import s from './AnimatedCheck.module.scss';

/** The drawn tick shown when a payment is confirmed. */
export function AnimatedCheck({ size = 76 }) {
  const reduced = usePrefersReducedMotion();
  const t = (delay) => (reduced ? { duration: 0 } : { duration: 0.55, delay, ease: [0.65, 0, 0.35, 1] });
  return (
    <svg className={s.check} style={{ width: size, height: size }} viewBox="0 0 72 72" aria-hidden="true">
      <motion.circle cx="36" cy="36" r="33" fill="none" strokeWidth="3" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={t(0)} />
      <motion.path d="M22 37.5 31.5 47 50 27" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={t(0.45)} />
    </svg>
  );
}

/** A quiet spinner for "waiting on the payment provider". */
export function Spinner() {
  return <span className={s.spinner} aria-hidden="true" />;
}
