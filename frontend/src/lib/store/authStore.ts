import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { User } from '@/types';
import { useWorkspaceStore } from './workspaceStore';
import { useChatStore } from './chatStore';

interface AuthState {
  user: User | null;
  token: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  _hasHydrated: boolean;
  /**
   * Indicates if authentication is currently in progress (e.g., processing magic link token).
   * When true, components should not make authenticated API calls or redirect to login.
   */
  isAuthenticating: boolean;
  setAuth: (user: User, token: string, refreshToken?: string) => void;
  updateUser: (user: User) => void;
  clearAuth: () => void;
  setHasHydrated: (state: boolean) => void;
  setIsAuthenticating: (state: boolean) => void;
}

// Check if there's a token in URL on initial load (before React hydrates)
const getInitialAuthenticatingState = (): boolean => {
  if (typeof window !== 'undefined') {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.has('token');
  }
  return false;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set, _get) => ({
      user: null,
      token: null,
      refreshToken: null,
      isAuthenticated: false,
      _hasHydrated: false,
      isAuthenticating: getInitialAuthenticatingState(),
      setAuth: (user, token, refreshToken) => {
        localStorage.setItem('auth_token', token);
        set({ user, token, refreshToken, isAuthenticated: true, isAuthenticating: false });
      },
      updateUser: (user) => {
        set({ user });
      },
      clearAuth: () => {
        localStorage.removeItem('auth_token');
        set({ user: null, token: null, refreshToken: null, isAuthenticated: false });
        // T011: Reset other stores to prevent stale data from previous user
        useWorkspaceStore.getState().reset();
        useChatStore.getState().setMessages([]);
        useChatStore.getState().setSessions([]);
        useChatStore.getState().setCurrentSession(null);
        useChatStore.getState().setWsConnected(false);
      },
      setHasHydrated: (state: boolean) => {
        set({ _hasHydrated: state });
      },
      setIsAuthenticating: (state: boolean) => {
        set({ isAuthenticating: state });
      },
    }),
    {
      name: 'auth-storage',
      storage: createJSONStorage(() => localStorage),
      // Don't persist isAuthenticating - it's a transient state
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        refreshToken: state.refreshToken,
        isAuthenticated: state.isAuthenticated,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          // Check if token exists in either state or localStorage
          const token = state.token || localStorage.getItem('auth_token');
          if (token) {
            state.token = token;
            state.isAuthenticated = true;
          }
          // Mark as hydrated
          state._hasHydrated = true;
          // Re-check if we're authenticating (URL token)
          state.isAuthenticating = getInitialAuthenticatingState();
        }
      },
    }
  )
);
