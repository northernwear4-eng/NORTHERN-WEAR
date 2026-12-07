import { useId, useRef, useState } from 'react';
import clsx from 'clsx';
import { m as motion } from 'framer-motion';
import s from './Tabs.module.scss';

/**
 * Accessible tabs with an animated underline.
 *   items: [{ id, label, content, count? }]   value/onChange optional (uncontrolled by default)
 */
export function Tabs({ items, value, onChange, defaultValue, className, panelClassName, variant = 'underline' }) {
  const baseId = useId();
  const [inner, setInner] = useState(defaultValue ?? items[0]?.id);
  const active = value ?? inner;
  const listRef = useRef(null);

  const select = (id) => {
    if (value === undefined) setInner(id);
    onChange?.(id);
  };

  const onKeyDown = (e) => {
    const idx = items.findIndex((t) => t.id === active);
    const map = { ArrowRight: 1, ArrowLeft: -1 };
    let next = null;
    if (e.key in map) next = (idx + map[e.key] + items.length) % items.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = items.length - 1;
    if (next === null) return;
    e.preventDefault();
    select(items[next].id);
    listRef.current?.querySelectorAll('[role="tab"]')[next]?.focus();
  };

  const current = items.find((t) => t.id === active);

  return (
    <div className={className}>
      <div ref={listRef} role="tablist" className={clsx(s.list, s[variant])} onKeyDown={onKeyDown}>
        {items.map((t) => {
          const selected = t.id === active;
          return (
            <button
              key={t.id}
              role="tab"
              type="button"
              id={`${baseId}-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              className={clsx(s.tab, selected && s.selected)}
              onClick={() => select(t.id)}
            >
              {t.label}
              {t.count != null && <span className={s.count}>{t.count}</span>}
              {selected && <motion.span layoutId={`${baseId}-indicator`} className={s.indicator} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }} />}
            </button>
          );
        })}
      </div>
      {current?.content !== undefined && (
        <div role="tabpanel" id={`${baseId}-panel-${active}`} aria-labelledby={`${baseId}-tab-${active}`} tabIndex={0} className={clsx(s.panel, panelClassName)}>
          {current.content}
        </div>
      )}
    </div>
  );
}
