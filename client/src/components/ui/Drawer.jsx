import { useId } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m as motion } from 'framer-motion';
import clsx from 'clsx';
import { X } from 'lucide-react';
import { useOverlay } from '@/hooks/useOverlay';
import { useHydrated } from '@/hooks/useHydrated';
import s from './Drawer.module.scss';

/** Side panel (cart, filters, mobile navigation, admin detail views). */
export function Drawer({ open, onClose, side = 'right', title, children, footer, width = 440, className, bare }) {
  const titleId = useId();
  const ref = useOverlay(open, onClose);
  const offscreen = side === 'right' ? '100%' : '-100%';
  const hydrated = useHydrated();

  // Portals go into document.body, which a prerendered page doesn't have yet.
  if (!hydrated) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className={s.root}>
          <motion.div className={s.backdrop} onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} aria-hidden="true" />
          <motion.aside
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-label={title ? undefined : 'Panel'}
            tabIndex={-1}
            className={clsx(s.panel, s[side], className)}
            style={{ '--drawer-w': typeof width === 'number' ? `${width}px` : width }}
            initial={{ x: offscreen }}
            animate={{ x: 0 }}
            exit={{ x: offscreen }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {!bare && (
              <header className={s.header}>
                <h2 id={titleId} className={s.title}>
                  {title}
                </h2>
                <button type="button" className={s.close} onClick={onClose} aria-label="Close">
                  <X size={20} />
                </button>
              </header>
            )}
            <div className={clsx(s.body, bare && s.bareBody)}>{children}</div>
            {footer && <footer className={s.footer}>{footer}</footer>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
