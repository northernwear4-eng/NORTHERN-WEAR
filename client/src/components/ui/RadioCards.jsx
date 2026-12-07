import { useId } from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { formatNaira } from '@/lib/format';
import s from './RadioCards.module.scss';

/**
 * Visual option cards (configurator options, payment plans, appointment types).
 * Built on native radio/checkbox inputs, so arrow keys and screen readers work.
 *   options: [{ value, label, description?, image?, swatch?, priceDelta?, meta?, disabled? }]
 *   multiple: true → checkboxes; value is then an array.
 */
export function RadioCards({ name, legend, hideLegend, options, value, onChange, multiple = false, columns = 2, size = 'md', error, className }) {
  const groupId = useId();
  const isChecked = (v) => (multiple ? (value || []).includes(v) : value === v);

  const handle = (v) => {
    if (!multiple) return onChange(v);
    const current = new Set(value || []);
    current.has(v) ? current.delete(v) : current.add(v);
    onChange([...current]);
  };

  return (
    <fieldset className={clsx(s.fieldset, className)} aria-describedby={error ? `${groupId}-error` : undefined}>
      {legend && <legend className={clsx(s.legend, hideLegend && 'visually-hidden')}>{legend}</legend>}
      {/* Cards that carry a sentence of description stack one per row on small phones. */}
      <div className={clsx(s.grid, s[size], options.some((o) => o.description) && s.wordy)} style={{ '--cols': columns }}>
        {options.map((o) => {
          const checked = isChecked(o.value);
          return (
            <label key={o.value} className={clsx(s.card, checked && s.checked, o.disabled && s.disabled)}>
              <input
                type={multiple ? 'checkbox' : 'radio'}
                name={name}
                value={o.value}
                checked={checked}
                disabled={o.disabled}
                onChange={() => handle(o.value)}
                className={s.input}
              />
              {o.image && <img src={o.image} alt="" className={s.image} loading="lazy" />}
              {o.swatch && <span className={s.swatch} style={{ background: o.swatch }} aria-hidden="true" />}
              <span className={s.body}>
                <span className={s.label}>{o.label}</span>
                {o.description && <span className={s.desc}>{o.description}</span>}
                {o.meta && <span className={s.meta}>{o.meta}</span>}
              </span>
              {typeof o.priceDelta === 'number' && o.priceDelta !== 0 && (
                <span className={s.price}>+{formatNaira(o.priceDelta)}</span>
              )}
              <span className={s.tick} aria-hidden="true">
                <Check size={12} strokeWidth={3} />
              </span>
            </label>
          );
        })}
      </div>
      {error && (
        <p id={`${groupId}-error`} className={s.error} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
