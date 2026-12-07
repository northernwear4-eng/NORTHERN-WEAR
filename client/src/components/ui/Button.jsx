import { forwardRef } from 'react';
import clsx from 'clsx';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import s from './Button.module.scss';

/**
 * One button hierarchy for the whole product:
 *   primary · secondary · ghost · destructive · light (on photos/bands) · link
 * Pass `to` for an internal link (prefetches on hover), `href` for external.
 */
export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', loading = false, disabled, iconLeft, iconRight, fullWidth, to, href, className, children, type = 'button', ...rest },
  ref
) {
  const cls = clsx(s.btn, s[variant], s[size], fullWidth && s.full, loading && s.loading, className);
  const content = (
    <>
      {loading && <span className={s.spinner} aria-hidden="true" />}
      {iconLeft && <span className={s.icon} aria-hidden="true">{iconLeft}</span>}
      {children != null && <span className={s.label}>{children}</span>}
      {iconRight && <span className={clsx(s.icon, s.iconRight)} aria-hidden="true">{iconRight}</span>}
    </>
  );

  if (to) return <PrefetchLink ref={ref} to={to} className={cls} {...rest}>{content}</PrefetchLink>;
  if (href) return <a ref={ref} href={href} className={cls} {...rest}>{content}</a>;
  return (
    <button ref={ref} type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {content}
    </button>
  );
});

/** Square icon-only button. `label` is required for screen readers. */
export const IconButton = forwardRef(function IconButton({ label, children, className, variant = 'ghost', size = 'md', badge, ...rest }, ref) {
  return (
    <button ref={ref} type="button" aria-label={label} title={label} className={clsx(s.iconBtn, s[`icon-${variant}`], s[`icon-${size}`], className)} {...rest}>
      {children}
      {badge ? <span className={s.badge} aria-hidden="true">{badge > 99 ? '99+' : badge}</span> : null}
    </button>
  );
});
