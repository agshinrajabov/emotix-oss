import { apiClient } from './client';

export interface SupportTicket {
  id: string;
  userId: string;
  category: 'technical' | 'billing' | 'feature' | 'general';
  subject: string;
  message: string;
  email: string;
  attachments: {
    filename: string;
    originalName: string;
    size: number;
    mimeType: string;
    url: string;
  }[] | null;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  response?: string;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    name: string;
    email: string;
    avatar: string | null;
  };
}

export interface SupportTicketReply {
  id: string;
  ticketId: string;
  userId: string | null;
  message: string;
  attachments: {
    filename: string;
    originalName: string;
    size: number;
    mimeType: string;
    url: string;
  }[] | null;
  isAdminReply: boolean;
  adminName: string | null;
  isInternal: boolean;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    name: string;
    email: string;
    avatar: string | null;
  };
}

export interface CreateTicketData {
  category: 'technical' | 'billing' | 'feature' | 'general';
  subject: string;
  message: string;
  email: string;
  attachments?: File[];
}

export const supportApi = {
  /**
   * Create a new support ticket
   */
  createTicket: async (data: CreateTicketData): Promise<{ message: string; data: { id: string } }> => {
    const formData = new FormData();
    formData.append('category', data.category);
    formData.append('subject', data.subject);
    formData.append('message', data.message);
    formData.append('email', data.email);

    if (data.attachments) {
      data.attachments.forEach((file) => {
        formData.append('attachments', file);
      });
    }

    const response = await apiClient.post('/api/support/tickets', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  /**
   * Get all tickets for the current user
   */
  getTickets: async (): Promise<SupportTicket[]> => {
    const response = await apiClient.get('/api/support/tickets');
    return response.data.data;
  },

  /**
   * Get a single ticket by ID
   */
  getTicket: async (id: string): Promise<SupportTicket> => {
    const response = await apiClient.get(`/api/support/tickets/${id}`);
    return response.data.data;
  },

  /**
   * Get all replies for a ticket
   */
  getReplies: async (ticketId: string): Promise<SupportTicketReply[]> => {
    const response = await apiClient.get(`/api/support/tickets/${ticketId}/replies`);
    return response.data.data;
  },

  /**
   * Add a reply to a ticket
   */
  addReply: async (
    ticketId: string,
    message: string,
    attachments?: File[]
  ): Promise<{ message: string; data: SupportTicketReply }> => {
    const formData = new FormData();
    formData.append('message', message);

    if (attachments) {
      attachments.forEach((file) => {
        formData.append('attachments', file);
      });
    }

    const response = await apiClient.post(`/api/support/tickets/${ticketId}/reply`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },
};
