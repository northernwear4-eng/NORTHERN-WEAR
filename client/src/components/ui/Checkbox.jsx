import { forwardRef, useId } from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import s from './Checkbox.module.scss';

export const Checkbox = forwardRef(function Checkbox({ label, description, error, className, id: idProp, ...rest }, ref) {
  const autoId = useId();
  const id = idProp || autoId;
  return (
    <div className={clsx(s.wrap, className)}>
      <label htmlFor={id} className={s.row}>
        <span className={s.boxWrap}>
          <input
            ref={ref}
            id={id}
            type="checkbox"
            className={s.input}
            aria-invalid={!!error || undefined}
            aria-describedby={error ? `${id}-error` : description ? `${id}-desc` : undefined}
            {...rest}
          />
          <span className={s.box} aria-hidden="true">
            <Check size={14} strokeWidth={3} />
          </span>
        </span>
        <span className={s.text}>
          <span className={s.label}>{label}</span>
          {description && (
            <span id={`${id}-desc`} className={s.desc}>
              {description}
            </span>
          )}
        </span>
      </label>
      {error && (
        <p id={`${id}-error`} className={s.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
});
