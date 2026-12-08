import { create } from 'zustand';

/**
 * The sign-in modal that can open from anywhere. Opened for an action (save,
 * pay, enrol, apply) it never navigates away: after a successful sign-in it
 * runs `onSuccess` so that action simply continues. Opened from the header
 * with `toDashboard`, it takes the person to their dashboard instead.
 */
export const useAuthModal = create((set, get) => ({
  isOpen: false,
  view: 'login', // 'login' | 'register' | 'forgot'
  reason: null,
  onSuccess: null,
  toDashboard: false,

  open({ view = 'login', reason = null, onSuccess = null, toDashboard = false } = {}) {
    set({ isOpen: true, view, reason, onSuccess, toDashboard });
  },
  setView(view) {
    set({ view });
  },
  close() {
    set({ isOpen: false, onSuccess: null, toDashboard: false });
  },
  /** Called by the auth forms after a session is created. */
  complete(user) {
    const cb = get().onSuccess;
    set({ isOpen: false, onSuccess: null, toDashboard: false });
    if (cb) queueMicrotask(() => cb(user));
  },
}));
