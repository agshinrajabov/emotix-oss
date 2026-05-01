import { apiClient } from './client';
import type { AuthResponse, User } from '@/types';

export const authApi = {
  register: async (data: { 
    email: string; 
    agreeToTerms?: boolean;
    phone_alt?: string;
    sec_id?: string;
    sec_nonce?: string;
    sec_sol?: string;
    sec_ts?: string;
  }): Promise<AuthResponse> => {
    const response = await apiClient.post('/api/auth/register', data);
    return response.data;
  },

  login: async (email: string): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/auth/login', { email });
    return response.data;
  },

  getCurrentUser: async (): Promise<User> => {
    const response = await apiClient.get('/api/auth/me');
    return response.data.data;
  },

  verifyEmail: async (token: string): Promise<{ message: string; user: User }> => {
    const response = await apiClient.get(`/api/auth/verify/${token}`);
    return response.data;
  },

  resendVerification: async (email: string): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/auth/resend-verification', { email });
    return response.data;
  },

  forgotPassword: async (email: string): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/auth/forgot-password', { email });
    return response.data;
  },

  resetPassword: async (token: string, password: string): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/auth/reset-password', { token, newPassword: password });
    return response.data;
  },

  // Invitation flow
  validateInvitation: async (token: string): Promise<{
    id: string;
    email: string;
    companyName: string | null;
    initialCredits: number;
    expiresAt: string;
  }> => {
    const response = await apiClient.get(`/api/auth/invite/${token}`);
    return response.data;
  },

  acceptInvitation: async (data: { token: string; name: string; password: string }): Promise<{
    token: string;
    user: User;
    invitationId: string;
  }> => {
    const response = await apiClient.post('/api/auth/invite/accept', data);
    return response.data;
  },

  verifyInvitationCode: async (data: { invitationId: string; code: string }): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/auth/invite/verify-code', data);
    return response.data;
  },

  resendInvitationCode: async (invitationId: string): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/auth/invite/resend-code', { invitationId });
    return response.data;
  },
};
