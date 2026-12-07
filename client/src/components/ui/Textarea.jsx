import { forwardRef, useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import { Field, describedBy } from './Field';
import s from './Textarea.module.scss';

/** How close to the limit before the count is read out to screen readers. */
const ANNOUNCE_WITHIN = 20;

export const Textarea = forwardRef(function Textarea(
  { label, hint, error, required, optional, className, maxLength, rows = 4, id: idProp, onChange, ...rest },
  ref
) {
  const autoId = useId();
  const id = idProp || autoId;
  const el = useRef(null);
  const [count, setCount] = useState(String(rest.defaultValue ?? rest.value ?? '').length);

  // Hand the element to the caller's ref (react-hook-form's register) and keep it ourselves.
  const setRefs = useCallback(
    (node) => {
      el.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref]
  );

  // Forms write saved text straight into the element (default values, reset() after a
  // save) without an input event. Read the real length after each render so a prefilled
  // field never shows "0 / 200". No dependency list on purpose: nothing React can see
  // changes when that happens. It can't loop: an unchanged count is the same state, so
  // React skips the update.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (!maxLength || rest.value !== undefined) return;
    const n = el.current?.value.length ?? 0;
    setCount((c) => (c === n ? c : n));
  });

  const shown = rest.value !== undefined ? String(rest.value ?? '').length : count;

  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} optional={optional} className={className}>
      <textarea
        ref={setRefs}
        id={id}
        rows={rows}
        maxLength={maxLength}
        className={s.textarea}
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy(id, { error, hint })}
        onChange={(e) => {
          setCount(e.target.value.length);
          onChange?.(e);
        }}
        {...rest}
      />
      {maxLength && (
        // Read out only near the limit; announcing every keystroke would drown the typing.
        <span className={s.count} aria-live={maxLength - shown <= ANNOUNCE_WITHIN ? 'polite' : 'off'}>
          {shown} / {maxLength}
        </span>
      )}
    </Field>
  );
});
