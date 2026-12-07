import clsx from 'clsx';
import s from './EmptyState.module.scss';

/** Every empty list says what it is and offers the next useful step. */
export function EmptyState({ icon, title, description, action, compact, className }) {
  return (
    <div className={clsx(s.empty, compact && s.compact, className)}>
      {icon && <div className={s.icon} aria-hidden="true">{icon}</div>}
      <h3 className={s.title}>{title}</h3>
      {description && <p className={s.description}>{description}</p>}
      {action && <div className={s.action}>{action}</div>}
    </div>
  );
}
