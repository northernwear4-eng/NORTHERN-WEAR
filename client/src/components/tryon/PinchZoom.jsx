import { useRef, useState } from 'react';
import { ZoomOut } from 'lucide-react';
import s from './studio.module.scss';

/**
 * Two-finger pinch to zoom (up to 4×), drag to pan while zoomed, double-tap
 * to toggle 2×. At 1× single-finger gestures pass through to the child (the
 * compare slider), so both work together.
 */
export function PinchZoom({ children, enabled = true }) {
  const [t, setT] = useState({ scale: 1, x: 0, y: 0 });
  const pointers = useRef(new Map());
  const start = useRef(null);
  const lastTap = useRef(0);

  const clamp = (next) => {
    const scale = Math.min(4, Math.max(1, next.scale));
    if (scale === 1) return { scale: 1, x: 0, y: 0 };
    const lim = ((scale - 1) / 2) * 100; // percent of the box
    return { scale, x: Math.min(lim, Math.max(-lim, next.x)), y: Math.min(lim, Math.max(-lim, next.y)) };
  };

  const dist = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  if (!enabled) return children;

  return (
    <div
      className={s.zoom}
      style={{ touchAction: t.scale > 1 ? 'none' : 'pan-y' }}
      onPointerDownCapture={(e) => {
        if (e.pointerType !== 'touch') return;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const now = Date.now();
        if (pointers.current.size === 1 && now - lastTap.current < 280) {
          setT((cur) => (cur.scale > 1 ? { scale: 1, x: 0, y: 0 } : { scale: 2, x: 0, y: 0 }));
          lastTap.current = 0;
        } else lastTap.current = now;
        if (pointers.current.size === 2) start.current = { d: dist(), t };
        else if (t.scale > 1) start.current = { px: e.clientX, py: e.clientY, t };
        if (pointers.current.size === 2 || t.scale > 1) e.stopPropagation();
      }}
      onPointerMoveCapture={(e) => {
        if (!pointers.current.has(e.pointerId)) return;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const box = e.currentTarget.getBoundingClientRect();
        if (pointers.current.size === 2 && start.current?.d) {
          e.stopPropagation();
          setT(clamp({ ...start.current.t, scale: start.current.t.scale * (dist() / start.current.d) }));
        } else if (t.scale > 1 && start.current?.px != null) {
          e.stopPropagation();
          setT(clamp({ ...start.current.t, x: start.current.t.x + ((e.clientX - start.current.px) / box.width) * 100, y: start.current.t.y + ((e.clientY - start.current.py) / box.height) * 100 }));
        }
      }}
      onPointerUpCapture={(e) => {
        pointers.current.delete(e.pointerId);
        start.current = pointers.current.size === 1 && t.scale > 1 ? { px: [...pointers.current.values()][0].x, py: [...pointers.current.values()][0].y, t } : null;
      }}
      onPointerCancelCapture={(e) => pointers.current.delete(e.pointerId)}
    >
      <div className={s.zoomInner} style={{ transform: `translate(${t.x}%, ${t.y}%) scale(${t.scale})`, pointerEvents: t.scale > 1 ? 'none' : undefined }}>
        {children}
      </div>
      {t.scale > 1 && (
        <button type="button" className={s.zoomReset} onClick={() => setT({ scale: 1, x: 0, y: 0 })}>
          <ZoomOut size={15} aria-hidden="true" /> Reset zoom
        </button>
      )}
    </div>
  );
}
