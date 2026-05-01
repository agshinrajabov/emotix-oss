import axios from 'axios';

// Get API_URL - validate only at runtime, not during build
export const API_URL = (() => {
  const url = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
  
  // Only validate in browser runtime (not during build/SSR)
  if (typeof window !== 'undefined' && process.env.NODE_ENV === 'production' && !process.env.NEXT_PUBLIC_API_URL) {
    console.error('❌ NEXT_PUBLIC_API_URL is required in production!');
  }
  
  return url;
})();

export const apiClient = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Check if authentication is currently in progress (e.g., magic link flow).
 * This is checked from both the Zustand store and URL to handle all cases.
 */
const isAuthenticationInProgress = (): boolean => {
  if (typeof window === 'undefined') return false;
  
  // Check URL for token parameter (magic link flow)
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.has('token')) return true;
  
  // Check Zustand store state
  try {
    const authStorage = localStorage.getItem('auth-storage');
    if (authStorage) {
      const parsed = JSON.parse(authStorage);
      if (parsed?.state?.isAuthenticating) return true;
    }
  } catch {
    // Ignore parse errors
  }
  
  return false;
};

// Add token to requests if available
apiClient.interceptors.request.use((config) => {
  // Only access localStorage in browser environment
  if (typeof window !== 'undefined') {
    // Try to get token from localStorage first
    let token = localStorage.getItem('auth_token');
    
    // If not in localStorage, try to get from Zustand store
    if (!token) {
      try {
        const authStorage = localStorage.getItem('auth-storage');
        if (authStorage) {
          const parsed = JSON.parse(authStorage);
          token = parsed?.state?.token || null;
        }
      } catch {
        // Failed to parse auth storage - will fallback to direct token
      }
    }
    
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Handle 401 (unauthorized), 402 (payment required), and token expiration
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // 402 — credit/limit errors: surface to user via credit error store
    if (error.response?.status === 402) {
      const data = error.response.data;
      if (typeof window !== 'undefined') {
        try {
          const { useCreditErrorStore } = await import('../hooks/useCreditError');
          useCreditErrorStore.getState().showError({
            required: data?.details?.required,
            available: data?.details?.available,
            code: data?.code,
            message: data?.error || data?.message,
            options: data?.options,
          });
        } catch {
          // Store not available (SSR) — fall through
        }
      }
      return Promise.reject(error);
    }

    if (error.response?.status === 401) {
      // Check if it's a token expiration
      if (error.response?.data?.code === 'TOKEN_EXPIRED' && !originalRequest._retry) {
        originalRequest._retry = true;
        
        // Try to refresh token
        try {
          const authStorage = localStorage.getItem('auth-storage');
          if (authStorage) {
            const parsed = JSON.parse(authStorage);
            const refreshToken = parsed?.state?.refreshToken;
            
            if (refreshToken) {
              const response = await axios.post(`${API_URL}/api/auth/refresh`, {
                refreshToken,
              });
              
              const { token } = response.data.data;

              // Update token in storage
              localStorage.setItem('auth_token', token);
              const newAuthStorage = {
                ...parsed,
                state: {
                  ...parsed.state,
                  token,
                },
              };
              localStorage.setItem('auth-storage', JSON.stringify(newAuthStorage));

              // T006: Sync Zustand in-memory state so components read the fresh token
              try {
                const { useAuthStore } = await import('../store/authStore');
                useAuthStore.setState({ token });
              } catch {
                // Store not available (SSR)
              }
              
              // Retry original request with new token
              originalRequest.headers.Authorization = `Bearer ${token}`;
              return apiClient(originalRequest);
            }
          }
        } catch {
          // Token refresh failed - will logout user
        }
      }
      
      // If refresh failed or other 401 error, logout
      // BUT: Don't logout if authentication is in progress (magic link flow)
      if (typeof window !== 'undefined') {
        // Check if we're in the middle of authentication
        if (isAuthenticationInProgress()) {
          // Don't clear storage or redirect - let the auth flow complete
          return Promise.reject(error);
        }
        
        // Normal 401 handling - clear storage and redirect
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth-storage');
      
        const errorMessage = error.response?.data?.error || 'Session expired';
        if (window.location.pathname !== '/login') {
          window.location.href = `/login?expired=true&message=${encodeURIComponent(errorMessage)}`;
        }
      }
    }
    
    return Promise.reject(error);
  }
);

