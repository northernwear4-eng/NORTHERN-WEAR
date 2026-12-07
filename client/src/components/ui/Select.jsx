import { forwardRef, useId } from 'react';
import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';
import { Field, describedBy } from './Field';
import s from './Select.module.scss';

/** Native select (best on mobile and for screen readers), styled to match. */
export const Select = forwardRef(function Select(
  { label, hint, error, options = [], placeholder, required, optional, className, id: idProp, children, ...rest },
  ref
) {
  const autoId = useId();
  const id = idProp || autoId;
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} optional={optional} className={className}>
      <div className={s.wrap}>
        <select
          ref={ref}
          id={id}
          className={clsx(s.select)}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy(id, { error, hint })}
          {...rest}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {children ||
            options.map((o) => (
              <option key={o.value} value={o.value} disabled={o.disabled}>
                {o.label}
              </option>
            ))}
        </select>
        <ChevronDown className={s.chevron} size={18} aria-hidden="true" />
      </div>
    </Field>
  );
});
