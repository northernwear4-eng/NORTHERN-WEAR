import { create } from 'zustand';

/**
 * The sign-in modal that can open from anywhere. It never navigates away:
 * after a successful sign-in it runs `onSuccess` so the user's original
 * action (save, pay, enrol, apply) simply continues.
 */
export const useAuthModal = create((set, get) => ({
  isOpen: false,
  view: 'login', // 'login' | 'register' | 'forgot'
  reason: null,
  onSuccess: null,

  open({ view = 'login', reason = null, onSuccess = null } = {}) {
    set({ isOpen: true, view, reason, onSuccess });
  },
  setView(view) {
    set({ view });
  },
  close() {
    set({ isOpen: false, onSuccess: null });
  },
  /** Called by the auth forms after a session is created. */
  complete(user) {
    const cb = get().onSuccess;
    set({ isOpen: false, onSuccess: null });
    if (cb) queueMicrotask(() => cb(user));
  },
}));
