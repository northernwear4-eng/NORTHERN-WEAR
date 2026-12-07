import { m as motion } from 'framer-motion';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import s from './workspace.module.scss';

/** A thin ring that fills to `value` percent. The number inside is the accessible text. */
export function ProgressRing({ value = 0, size = 112, stroke = 6, label, sub }) {
  const reduced = usePrefersReducedMotion();
  const r = (size - stroke) / 2;
  const pct = Math.max(0, Math.min(100, value)) / 100;
  return (
    <div className={s.ring} style={{ width: size, height: size }} role="img" aria-label={`${Math.round(value)}% ${sub || ''}`.trim()}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className={s.ringTrack} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          className={s.ringFill}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          initial={{ pathLength: reduced ? pct : 0 }}
          animate={{ pathLength: pct }}
          transition={{ duration: reduced ? 0 : 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <span className={s.ringLabel} aria-hidden="true">
        <strong>{label}</strong>
        {sub && <span>{sub}</span>}
      </span>
    </div>
  );
}
