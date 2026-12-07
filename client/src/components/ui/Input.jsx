import { forwardRef, useId, useState } from 'react';
import clsx from 'clsx';
import { Eye, EyeOff } from 'lucide-react';
import { Field, describedBy } from './Field';
import s from './Input.module.scss';

/**
 * Text input with label, hint, inline error, prefix/suffix adornments and a
 * show/hide toggle for passwords. Works with React Hook Form's register().
 */
export const Input = forwardRef(function Input(
  { label, hint, error, prefix, suffix, required, optional, className, inputClassName, type = 'text', id: idProp, ...rest },
  ref
) {
  const autoId = useId();
  const id = idProp || autoId;
  const [reveal, setReveal] = useState(false);
  const isPassword = type === 'password';

  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} optional={optional} className={className}>
      <div className={clsx(s.wrap, (prefix || suffix || isPassword) && s.adorned)} data-invalid={!!error || undefined}>
        {prefix && <span className={s.prefix}>{prefix}</span>}
        <input
          ref={ref}
          id={id}
          type={isPassword && reveal ? 'text' : type}
          className={clsx(s.input, inputClassName)}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy(id, { error, hint })}
          aria-required={required || undefined}
          {...rest}
        />
        {suffix && <span className={s.suffix}>{suffix}</span>}
        {isPassword && (
          <button
            type="button"
            className={s.reveal}
            onClick={() => setReveal((v) => !v)}
            aria-label={reveal ? 'Hide password' : 'Show password'}
            aria-pressed={reveal}
          >
            {reveal ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
    </Field>
  );
});
