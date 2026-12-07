import { AnimatePresence, m as motion } from 'framer-motion';
import { AlertCircle } from 'lucide-react';
import s from './Field.module.scss';

/** Label + control + hint/error, shared by every form input. */
export function Field({ id, label, hint, error, required, optional, children, className }) {
  return (
    <div className={[s.field, className].filter(Boolean).join(' ')}>
      {label && (
        <label htmlFor={id} className={s.label}>
          {label}
          {required && <span className={s.req} aria-hidden="true"> *</span>}
          {optional && <span className={s.optional}> (optional)</span>}
        </label>
      )}
      {children}
      <AnimatePresence initial={false} mode="wait">
        {error ? (
          <motion.p
            key="error"
            id={`${id}-error`}
            className={s.error}
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <AlertCircle size={14} aria-hidden="true" />
            {error}
          </motion.p>
        ) : hint ? (
          <p key="hint" id={`${id}-hint`} className={s.hint}>
            {hint}
          </p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export const describedBy = (id, { error, hint }) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);
