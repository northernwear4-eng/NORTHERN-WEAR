import clsx from 'clsx';
import s from './Badge.module.scss';

/** tone: neutral · accent · gold · success · danger · outline */
export function Badge({ tone = 'neutral', size = 'md', icon, children, className, ...rest }) {
  return (
    <span className={clsx(s.badge, s[tone], s[size], className)} {...rest}>
      {icon && <span className={s.icon} aria-hidden="true">{icon}</span>}
      {children}
    </span>
  );
}
