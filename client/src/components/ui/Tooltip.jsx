import { cloneElement, useId, useRef, useState } from 'react';
import clsx from 'clsx';
import s from './Tooltip.module.scss';

/** Hover/focus tooltip for short supplementary text. The trigger must be focusable. */
export function Tooltip({ content, side = 'top', delay = 250, children, className }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const timer = useRef();

  const show = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(true), delay);
  };
  const hide = () => {
    clearTimeout(timer.current);
    setOpen(false);
  };

  return (
    <span className={clsx(s.wrap, className)} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide} onKeyDown={(e) => e.key === 'Escape' && hide()}>
      {cloneElement(children, { 'aria-describedby': open ? id : undefined })}
      <span id={id} role="tooltip" className={clsx(s.tip, s[side], open && s.open)}>
        {content}
      </span>
    </span>
  );
}
