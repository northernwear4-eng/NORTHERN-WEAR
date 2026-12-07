import { useCallback, useRef, useState } from 'react';
import { ChevronsLeftRight } from 'lucide-react';
import s from './CompareSlider.module.scss';

/**
 * Before/after comparison. Drag anywhere (mouse, touch, pen), or focus the
 * handle and use the arrow keys. `ratio` is width / height of the photos.
 */
export function CompareSlider({ before, after, ratio = 3 / 4, beforeLabel = 'Before', afterLabel = 'After', disabled }) {
  const [pos, setPos] = useState(50);
  const ref = useRef(null);
  const dragging = useRef(false);

  const fromEvent = useCallback((e) => {
    const rect = ref.current.getBoundingClientRect();
    setPos(Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100)));
  }, []);

  const onPointerDown = (e) => {
    if (disabled || e.button > 0 || !e.isPrimary) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    fromEvent(e);
  };
  const onPointerMove = (e) => dragging.current && fromEvent(e);
  const onPointerUp = () => {
    dragging.current = false;
  };

  const onKeyDown = (e) => {
    const step = e.shiftKey ? 10 : 4;
    const keys = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step };
    if (keys[e.key] != null) {
      e.preventDefault();
      setPos((p) => Math.min(100, Math.max(0, p + keys[e.key])));
    } else if (e.key === 'Home') setPos(0);
    else if (e.key === 'End') setPos(100);
  };

  return (
    <div
      ref={ref}
      className={s.root}
      style={{ aspectRatio: String(ratio), '--pos': `${pos}%` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <img src={after} alt="You wearing the garment (AI preview)" className={s.img} draggable={false} />
      <div className={s.beforeClip} aria-hidden="true">
        <img src={before} alt="" className={s.img} draggable={false} />
      </div>
      <span className={`${s.tag} ${s.tagLeft}`} style={{ opacity: pos > 12 ? 1 : 0 }}>
        {beforeLabel}
      </span>
      <span className={`${s.tag} ${s.tagRight}`} style={{ opacity: pos < 88 ? 1 : 0 }}>
        {afterLabel}
      </span>
      <div className={s.divider} aria-hidden="true" />
      <div
        role="slider"
        tabIndex={0}
        aria-label="Compare your photo with the try-on"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pos)}
        aria-valuetext={`${Math.round(pos)}% original photo`}
        className={s.handle}
        onKeyDown={onKeyDown}
      >
        <ChevronsLeftRight size={18} aria-hidden="true" />
      </div>
    </div>
  );
}
