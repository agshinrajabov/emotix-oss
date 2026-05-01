import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

/** Resolve a relative upload path (e.g. /uploads/blog/...) to a full URL */
export function resolveUploadUrl(path: string | null | undefined): string {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  // API_URL ends with /api — strip that to get the server origin
  const origin = API_URL.replace(/\/api\/?$/, '');
  return `${origin}${path}`;
}

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true, // ✅ CRITICAL: Send httpOnly cookies with requests
});

// 🛡️ CSRF Token Management (sessionStorage + in-memory fallback)
let csrfToken: string | null = null;

export const setCsrfToken = (token: string) => {
  csrfToken = token;
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem('csrf-token', token);
  }
};

export const getCsrfToken = (): string | null => {
  // Always prefer the cookie value — it is the source of truth for double-submit
  // pattern. sessionStorage can go stale after backend restarts or cookie rotation.
  if (typeof document !== 'undefined') {
    const match = document.cookie.match(/csrf-token=([^;]+)/);
    if (match) {
      const cookieValue = match[1];
      // Keep in-memory and sessionStorage in sync with the cookie
      if (cookieValue !== csrfToken) {
        csrfToken = cookieValue;
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem('csrf-token', cookieValue);
        }
      }
      return cookieValue;
    }
  }

  // Fallback: in-memory or sessionStorage (SSR or cookie not yet set)
  if (csrfToken) return csrfToken;

  if (typeof sessionStorage !== 'undefined') {
    const stored = sessionStorage.getItem('csrf-token');
    if (stored) {
      csrfToken = stored;
      return stored;
    }
  }

  return null;
};

export const clearCsrfToken = () => {
  csrfToken = null;
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem('csrf-token');
  }
};

// Add CSRF token to requests (for state-changing operations)
api.interceptors.request.use((config) => {
  // Add CSRF token to POST, PUT, PATCH, DELETE requests
  if (config.method && ['post', 'put', 'patch', 'delete'].includes(config.method.toLowerCase())) {
    const token = getCsrfToken();
    if (token) {
      config.headers['X-CSRF-Token'] = token;
    }
  }
  return config;
});

// Handle responses — auto-retry on CSRF failure
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      // Unauthorized - clear CSRF token and redirect to login
      if (typeof window !== 'undefined') {
        clearCsrfToken();
        window.location.href = '/login';
      }
    }

    // Auto-retry once on CSRF token failure
    if (
      error.response?.status === 403 &&
      error.response?.data?.code === 'CSRF_VALIDATION_FAILED' &&
      !error.config?._csrfRetried
    ) {
      try {
        // Fetch a fresh CSRF token via re-auth check
        const meRes = await api.get('/auth/me');
        if (meRes.data?.csrfToken) {
          setCsrfToken(meRes.data.csrfToken);
        }
        // Wait past the dedup window (2s) to avoid DUPLICATE_REQUEST rejection
        await new Promise((resolve) => setTimeout(resolve, 2100));
        // Retry the original request
        error.config._csrfRetried = true;
        error.config.headers['X-CSRF-Token'] = getCsrfToken();
        return api(error.config);
      } catch {
        // Re-auth failed — redirect to login
        clearCsrfToken();
        if (typeof window !== 'undefined') {
          window.location.href = '/login';
        }
      }
    }

    return Promise.reject(error);
  }
);

// Backwards compatibility
export const apiClient = api;

