import { apiClient } from './client';

/**
 * Profile API module
 * All profile-related API calls
 */

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar?: string;
  emailVerified: boolean;
  phone?: string;
  location?: string;
  timezone?: string;
  bio?: string;
}

export interface NotificationPreferences {
  email: {
    agentActivities: boolean;
    taskCompletions: boolean;
    approvalRequests: boolean;
    projectUpdates: boolean;
    weeklySummary: boolean;
    billingAlerts: boolean;
  };
  inApp: {
    realTimeAlerts: boolean;
    agentMessages: boolean;
    systemUpdates: boolean;
  };
  quietHours: {
    enabled: boolean;
    start: string;
    end: string;
  };
}

export const getProfile = async (): Promise<UserProfile> => {
  const response = await apiClient.get('/api/auth/profile');
  return response.data.data;
};

export const updateProfile = async (data: Partial<UserProfile>): Promise<UserProfile> => {
  const response = await apiClient.patch('/api/auth/profile', data);
  return response.data.data;
};

/**
 * Upload avatar using multipart form data (alternative to base64)
 */
export const uploadAvatar = async (file: File): Promise<UserProfile> => {
  const formData = new FormData();
  formData.append('avatar', file);
  
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/avatar`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to upload avatar');
  }

  const result = await response.json();
  return result.data;
};

export const getNotificationPreferences = async (): Promise<NotificationPreferences> => {
  const response = await apiClient.get('/api/auth/notification-preferences');
  return response.data.data;
};

export const updateNotificationPreferences = async (
  preferences: NotificationPreferences
): Promise<NotificationPreferences> => {
  const response = await apiClient.patch('/api/auth/notification-preferences', preferences);
  return response.data.data;
};

/**
 * Update user password
 */
export const updatePassword = async (
  currentPassword: string,
  newPassword: string
): Promise<{ message: string }> => {
  const response = await apiClient.patch('/api/auth/password', {
    currentPassword,
    newPassword,
  });
  return response.data;
};

/**
 * Delete user account
 */
export const deleteAccount = async (): Promise<{ message: string }> => {
  const response = await apiClient.delete('/api/auth/account');
  return response.data;
};

/**
 * Profile API object (for named imports)
 */
export const profileApi = {
  getProfile,
  updateProfile,
  uploadAvatar,
  getNotificationPreferences,
  updateNotificationPreferences,
  updatePassword,
  deleteAccount,
};