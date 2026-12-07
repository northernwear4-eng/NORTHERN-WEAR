import clsx from 'clsx';
import s from './Card.module.scss';

export function Card({ as: Tag = 'div', interactive, padding = 'md', className, children, ...rest }) {
  return (
    <Tag className={clsx(s.card, s[`p-${padding}`], interactive && s.interactive, className)} {...rest}>
      {children}
    </Tag>
  );
}

export function CardHeader({ title, description, action, className }) {
  return (
    <div className={clsx(s.header, className)}>
      <div className={s.heading}>
        <h3 className={s.title}>{title}</h3>
        {description && <p className={s.description}>{description}</p>}
      </div>
      {action}
    </div>
  );
}
