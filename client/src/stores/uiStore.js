import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const systemTheme = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

const readTheme = () => {
  try {
    return localStorage.getItem('nw-theme') || systemTheme();
  } catch {
    return 'light';
  }
};

export const useThemeStore = create((set, get) => ({
  theme: readTheme(),
  setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('nw-theme', theme);
    } catch {
      /* ignore */
    }
    set({ theme });
  },
  toggle() {
    get().setTheme(get().theme === 'dark' ? 'light' : 'dark');
  },
}));

/** Admin sidebar collapsed state survives reloads. */
export const useAdminUi = create(
  persist((set) => ({ collapsed: false, toggle: () => set((s) => ({ collapsed: !s.collapsed })) }), { name: 'nw-admin-ui' })
);
