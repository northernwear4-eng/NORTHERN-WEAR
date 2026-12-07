import clsx from 'clsx';
import s from './Skeleton.module.scss';

/** Placeholder shaped like the content it stands in for. */
export function Skeleton({ width, height, radius, variant = 'rect', lines, className, style }) {
  if (lines) {
    return (
      <span className={clsx(s.lines, className)} aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => (
          <span key={i} className={clsx(s.skeleton, s.text)} style={{ width: i === lines - 1 ? '62%' : '100%' }} />
        ))}
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={clsx(s.skeleton, s[variant], className)}
      style={{ width, height, borderRadius: radius, ...style }}
    />
  );
}
