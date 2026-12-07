import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { GripVertical } from 'lucide-react';
import s from './Kanban.module.scss';

const DRAG_THRESHOLD = 6;

/**
 * A board of columns you can move cards between, used for production orders
 * and the recruitment pipeline. Three ways to move a card:
 *   · drag it with a mouse or pen (the board scrolls when you near an edge);
 *   · on a phone, the "Move to" menu on each card (so the board still scrolls);
 *   · from the keyboard, focus the grip, Space to pick up, ← → to choose, Space to drop.
 * The board never decides whether a move is allowed: `onMove` does (and can
 * open a dialog instead, e.g. "Mark hired").
 *
 *   columns     [{ id, label, icon?, note?, muted? }]
 *   items       the cards; `columnOf(item)` says which column each is in
 *   labelOf     short name for a card, read out to screen readers ("NW-10023")
 *   renderCard  (item, { floating }) => card contents
 *   onOpen      click on a card (not on its controls)
 *   onMove      (item, columnId)
 *   moveTargets (item) => column ids offered in its menu (default: every other column)
 *   noun        "orders", "applicants"; used in column labels
 */
export function Kanban({ columns, items, columnOf, labelOf, renderCard, onOpen, onMove, moveTargets, noun = 'cards', className }) {
  const boardRef = useRef(null);
  const press = useRef(null); // a pointer press that hasn't become a drag yet
  const dragged = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });
  const [drag, setDrag] = useState(null); // { item, x, y, w, ox, oy, over }
  const [kbd, setKbd] = useState(null); // { item, target }
  const [announce, setAnnounce] = useState('');
  const ids = useMemo(() => columns.map((c) => c.id), [columns]);
  const labelFor = useCallback((id) => columns.find((c) => c.id === id)?.label || id, [columns]);

  const byColumn = useMemo(() => {
    const map = Object.fromEntries(ids.map((c) => [c, []]));
    for (const it of items) map[columnOf(it)]?.push(it);
    return map;
  }, [ids, items, columnOf]);

  const drop = useCallback(
    (item, col) => {
      if (!col || col === columnOf(item)) return;
      onMove(item, col);
    },
    [columnOf, onMove]
  );

  const onPointerDown = (e, item) => {
    if (e.pointerType === 'touch' || e.button !== 0 || e.target.closest('select,a,input,textarea')) return;
    const card = e.currentTarget.getBoundingClientRect();
    press.current = { item, sx: e.clientX, sy: e.clientY, w: card.width, ox: e.clientX - card.left, oy: e.clientY - card.top };
  };

  useEffect(() => {
    let raf;
    const overAt = (x, y) => document.elementFromPoint(x, y)?.closest('[data-col]')?.getAttribute('data-col') || null;
    const onMovePointer = (e) => {
      const p = press.current;
      if (!p) return;
      pointer.current = { x: e.clientX, y: e.clientY };
      if (!p.started) {
        if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < DRAG_THRESHOLD) return;
        p.started = true;
        document.body.classList.add('is-dragging');
      }
      e.preventDefault();
      setDrag({ item: p.item, x: e.clientX, y: e.clientY, w: p.w, ox: p.ox, oy: p.oy, over: overAt(e.clientX, e.clientY) });
    };
    const onUp = (e) => {
      const p = press.current;
      press.current = null;
      document.body.classList.remove('is-dragging');
      if (!p?.started) return;
      dragged.current = Date.now();
      setDrag(null);
      drop(p.item, overAt(e.clientX, e.clientY));
    };
    const onCancel = () => {
      press.current = null;
      document.body.classList.remove('is-dragging');
      setDrag(null);
    };
    const edgeScroll = () => {
      const el = boardRef.current;
      if (press.current?.started && el) {
        const r = el.getBoundingClientRect();
        const { x } = pointer.current;
        if (x < r.left + 70) el.scrollLeft -= 14;
        else if (x > r.right - 70) el.scrollLeft += 14;
      }
      raf = requestAnimationFrame(edgeScroll);
    };
    raf = requestAnimationFrame(edgeScroll);
    const onKey = (e) => e.key === 'Escape' && onCancel();
    window.addEventListener('pointermove', onMovePointer, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMovePointer);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey);
    };
  }, [drop]);

  const onKeyPick = (e, item) => {
    const keys = [' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'Escape'];
    if (!keys.includes(e.key)) return;
    const name = labelOf(item);
    const here = columnOf(item);
    if (!kbd || kbd.item.id !== item.id) {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      setKbd({ item, target: here });
      setAnnounce(`Picked up ${name}, in ${labelFor(here)}. Use left and right arrows to choose a column, Space to drop, Escape to cancel.`);
      return;
    }
    e.preventDefault();
    if (e.key === 'Escape') {
      setKbd(null);
      setAnnounce(`${name} left in ${labelFor(here)}.`);
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const i = ids.indexOf(kbd.target) + (e.key === 'ArrowRight' ? 1 : -1);
      const target = ids[Math.max(0, Math.min(ids.length - 1, i))];
      setKbd({ item, target });
      setAnnounce(labelFor(target));
      document.querySelector(`[data-col="${target}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      return;
    }
    setKbd(null);
    setAnnounce(kbd.target === here ? `${name} left in place.` : `Moving ${name} to ${labelFor(kbd.target)}.`);
    drop(item, kbd.target);
  };

  const target = drag?.over || kbd?.target;
  const activeId = drag?.item.id || kbd?.item.id;
  const wasDragged = () => Date.now() - dragged.current < 250;

  return (
    <>
      <p className="visually-hidden" aria-live="assertive">
        {announce}
      </p>
      <div className={clsx(s.board, className)} ref={boardRef}>
        {columns.map((col) => {
          const Icon = col.icon;
          const list = byColumn[col.id];
          const isTarget = activeId && target === col.id;
          return (
            <section key={col.id} className={clsx(s.col, isTarget && s.colTarget, col.muted && s.colDone)} data-col={col.id} aria-label={`${col.label}, ${list.length} ${noun}`}>
              <header className={s.colHead}>
                {Icon && <Icon size={15} aria-hidden="true" />}
                <h2>{col.label}</h2>
                <span className={s.colCount}>{list.length}</span>
              </header>
              {col.note && <p className={s.colNote}>{col.note}</p>}
              <ul className={s.colList}>
                {list.map((it) => {
                  const name = labelOf(it);
                  const options = (moveTargets ? moveTargets(it) : ids).filter((c) => c !== columnOf(it));
                  return (
                    <li
                      key={it.id}
                      className={clsx(s.card, drag?.item.id === it.id && s.cardGhost, kbd?.item.id === it.id && s.cardPicked)}
                      onPointerDown={(e) => onPointerDown(e, it)}
                      onClick={(e) => {
                        if (wasDragged() || e.target.closest('a,button,select,input,label')) return;
                        onOpen?.(it);
                      }}
                    >
                      <button type="button" className={s.grip} aria-label={`Move ${name}. Press Space to pick up.`} aria-pressed={kbd?.item.id === it.id} onKeyDown={(e) => onKeyPick(e, it)}>
                        <GripVertical size={14} aria-hidden="true" />
                      </button>
                      {renderCard(it, { floating: false })}
                      {options.length > 0 && (
                        <label className={s.moveTo}>
                          <span className="visually-hidden">Move {name} to</span>
                          <select value="" onChange={(e) => drop(it, e.target.value)}>
                            <option value="" disabled>
                              Move to…
                            </option>
                            {options.map((c) => (
                              <option key={c} value={c}>
                                {labelFor(c)}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </li>
                  );
                })}
                {!list.length && <li className={s.colEmpty}>{isTarget ? 'Drop here' : 'Nothing here'}</li>}
              </ul>
            </section>
          );
        })}
      </div>
      {drag &&
        createPortal(
          <div className={clsx(s.card, s.cardFloat)} style={{ width: drag.w, transform: `translate(${drag.x - drag.ox}px, ${drag.y - drag.oy}px) rotate(1.5deg)` }} aria-hidden="true">
            {renderCard(drag.item, { floating: true })}
          </div>,
          document.body
        )}
    </>
  );
}
