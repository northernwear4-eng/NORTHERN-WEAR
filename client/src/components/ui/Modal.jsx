import { useId } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m as motion, useDragControls } from 'framer-motion';
import clsx from 'clsx';
import { X } from 'lucide-react';
import { useOverlay } from '@/hooks/useOverlay';
import { useHydrated } from '@/hooks/useHydrated';
import { useIsMobile } from '@/hooks/useMediaQuery';
import s from './Modal.module.scss';

const ease = [0.22, 1, 0.36, 1];

/**
 * Dialog that becomes a draggable bottom sheet on phones.
 * Focus is trapped, Escape closes, focus returns to the trigger.
 */
export function Modal({ open, onClose, title, description, children, footer, size = 'md', sheetOnMobile = true, dismissible = true, hideTitle, className }) {
  const isMobile = useIsMobile();
  const asSheet = sheetOnMobile && isMobile;
  const titleId = useId();
  const descId = useId();
  const ref = useOverlay(open, onClose, { dismissible });
  const drag = useDragControls();
  const hydrated = useHydrated();

  // Portals go into document.body, which a prerendered page doesn't have yet.
  if (!hydrated) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className={clsx(s.root, asSheet && s.rootSheet)}>
          <motion.div
            className={s.backdrop}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={dismissible ? onClose : undefined}
            aria-hidden="true"
          />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-describedby={description ? descId : undefined}
            tabIndex={-1}
            className={clsx(s.panel, asSheet ? s.sheet : s[size], className)}
            {...(asSheet
              ? {
                  initial: { y: '100%' },
                  animate: { y: 0 },
                  exit: { y: '100%' },
                  transition: { duration: 0.28, ease },
                  drag: dismissible ? 'y' : false,
                  dragListener: false,
                  dragControls: drag,
                  dragConstraints: { top: 0, bottom: 0 },
                  dragElastic: { top: 0, bottom: 0.6 },
                  onDragEnd: (_e, info) => {
                    if (info.offset.y > 120 || info.velocity.y > 600) onClose?.();
                  },
                }
              : {
                  initial: { opacity: 0, y: 12, scale: 0.98 },
                  animate: { opacity: 1, y: 0, scale: 1 },
                  exit: { opacity: 0, y: 8, scale: 0.98 },
                  transition: { duration: 0.22, ease },
                })}
          >
            {asSheet && (
              <div className={s.handleArea} onPointerDown={(e) => drag.start(e)} aria-hidden="true">
                <span className={s.handle} />
              </div>
            )}
            {(title || dismissible) && (
              <header className={clsx(s.header, hideTitle && s.headerBare)}>
                <div>
                  {title && (
                    <h2 id={titleId} className={clsx(s.title, hideTitle && 'visually-hidden')}>
                      {title}
                    </h2>
                  )}
                  {description && (
                    <p id={descId} className={s.description}>
                      {description}
                    </p>
                  )}
                </div>
                {dismissible && (
                  <button type="button" className={s.close} onClick={onClose} aria-label="Close">
                    <X size={20} />
                  </button>
                )}
              </header>
            )}
            <div className={s.body}>{children}</div>
            {footer && <footer className={s.footer}>{footer}</footer>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
