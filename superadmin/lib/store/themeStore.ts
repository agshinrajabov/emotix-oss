'use client';

import { create } from 'zustand';

type Theme = 'light' | 'dark';

interface ThemeState {
  theme: Theme;
  toggleTheme: () => void;
  initTheme: () => void;
}

const applyTheme = (theme: Theme) => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
};

export const useThemeStore = create<ThemeState>()((set, get) => ({
  theme: 'light',

  toggleTheme: () => {
    const newTheme = get().theme === 'light' ? 'dark' : 'light';
    localStorage.setItem('superadmin-theme', newTheme);
    applyTheme(newTheme);
    set({ theme: newTheme });
  },

  initTheme: () => {
    if (typeof window === 'undefined') return;
    localStorage.setItem('superadmin-theme', 'light');
    applyTheme('light');
    set({ theme: 'light' });
  },
}));
