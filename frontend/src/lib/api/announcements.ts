import { apiClient } from './client';

export interface Announcement {
  id: string;
  version: string;
  title: string;
  description: string;
  type: 'feature' | 'improvement' | 'bugfix' | 'announcement';
  imageUrl?: string;
  isHighlight: boolean;
  isActive: boolean;
  order: number;
  publishedAt: string;
  updatedAt: string;
  isRead?: boolean; // Added by frontend
}

export interface AnnouncementsResponse {
  announcements: Announcement[];
  unreadCount: number;
}

/**
 * Get all announcements with read status
 */
export const getAnnouncements = async (): Promise<AnnouncementsResponse> => {
  const response = await apiClient.get('/api/announcements');
  return response.data;
};

/**
 * Mark an announcement as read
 */
export const markAnnouncementAsRead = async (announcementId: string): Promise<void> => {
  await apiClient.post(`/api/announcements/${announcementId}/mark-read`);
};

/**
 * Mark all announcements as read
 */
export const markAllAnnouncementsAsRead = async (): Promise<void> => {
  await apiClient.post('/api/announcements/mark-all-read');
};

