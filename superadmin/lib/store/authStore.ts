'use client';

import { create } from 'zustand';
import { api, clearCsrfToken } from '@/lib/api/client';

interface AdminUser {
  id: string;
  email: string;
  name?: string;
  role: string;
}

interface AuthState {
  user: AdminUser | null;
  isAuthenticated: boolean;
  isVerifying: boolean;
  setUser: (user: AdminUser) => void;
  clearAuth: () => void;
  verifyAuth: () => Promise<boolean>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()((set) => ({
  user: null,
  isAuthenticated: false,
  isVerifying: true,

  setUser: (user) => {
    set({ user, isAuthenticated: true, isVerifying: false });
  },

  clearAuth: () => {
    clearCsrfToken();
    set({ user: null, isAuthenticated: false, isVerifying: false });
  },

  verifyAuth: async () => {
    set({ isVerifying: true });
    try {
      const response = await api.get('/superadmin/dashboard');
      if (response.data) {
        set({ isAuthenticated: true, isVerifying: false });
        return true;
      }
      set({ isAuthenticated: false, isVerifying: false });
      return false;
    } catch {
      clearCsrfToken();
      set({ isAuthenticated: false, isVerifying: false });
      return false;
    }
  },

  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      clearCsrfToken();
      set({ user: null, isAuthenticated: false, isVerifying: false });
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
    }
  },
}));
