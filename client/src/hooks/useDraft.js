import { useEffect, useRef, useState } from 'react';

const PREFIX = 'nw-draft:';
const read = (key) => {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

/**
 * Autosaves a React Hook Form to localStorage (debounced) so multi-step forms
 * survive refreshes and accidental closes. Returns a "resume" banner API.
 *   const draft = useFormDraft(form, 'apply:master-tailor');
 *   {draft.hasDraft && <ResumeBanner onResume={draft.restore} onDiscard={draft.discard} />}
 * Phase 3+ adds server sync for signed-in users on top of this.
 */
const DEFAULT_EXCLUDE = ['password', 'confirmPassword'];

export function useFormDraft(form, key, { delay = 600, exclude = DEFAULT_EXCLUDE, extra } = {}) {
  const [saved, setSaved] = useState(() => read(key));
  const [hasDraft, setHasDraft] = useState(() => !!read(key));
  const [savedAt, setSavedAt] = useState(null);
  const timer = useRef();
  const extraRef = useRef(extra);
  extraRef.current = extra;

  useEffect(() => {
    const sub = form.watch((values) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const clean = { ...values };
        exclude.forEach((f) => delete clean[f]);
        const payload = { values: clean, extra: extraRef.current?.(), at: Date.now() };
        try {
          localStorage.setItem(PREFIX + key, JSON.stringify(payload));
          setSavedAt(payload.at);
        } catch {
          /* storage full or private mode: autosave is best-effort */
        }
      }, delay);
    });
    return () => {
      sub.unsubscribe();
      clearTimeout(timer.current);
    };
  }, [form, key, delay, exclude]);

  return {
    hasDraft,
    savedAt,
    draft: saved,
    restore() {
      if (saved?.values) form.reset({ ...form.getValues(), ...saved.values });
      setHasDraft(false);
      return saved;
    },
    discard() {
      localStorage.removeItem(PREFIX + key);
      setSaved(null);
      setHasDraft(false);
    },
    clear() {
      clearTimeout(timer.current);
      localStorage.removeItem(PREFIX + key);
      setSaved(null);
    },
  };
}
