import { api, clearCsrfToken } from './api/client';

export const verifySuperAdminAccess = async (): Promise<boolean> => {
  try {
    await api.get('/superadmin/dashboard');
    return true;
  } catch {
    clearCsrfToken();
    return false;
  }
};

export const logout = async (): Promise<void> => {
  try {
    await api.post('/auth/logout');
  } catch (error) {
    console.error('Logout error:', error);
  } finally {
    clearCsrfToken();
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  }
};
