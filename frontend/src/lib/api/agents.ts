import { apiClient } from './client';
import type { Agent, AgentMessage } from '@/types';

export const agentApi = {
  getById: async (id: string): Promise<Agent> => {
    const response = await apiClient.get(`/api/agents/${id}`);
    return response.data.data;
  },

  update: async (
    id: string,
    data: Partial<Agent>
  ): Promise<Agent> => {
    const response = await apiClient.patch(`/api/agents/${id}`, data);
    return response.data.data;
  },

  updatePosition: async (
    id: string,
    position: { x: number; y: number; rotation: number }
  ): Promise<Agent> => {
    const response = await apiClient.patch(`/api/agents/${id}/position`, position);
    return response.data.data;
  },

  sendMessage: async (
    id: string,
    data: {
      receiverId: string;
      content: string;
      type?: string;
      metadata?: any;
    }
  ): Promise<AgentMessage> => {
    const response = await apiClient.post(`/api/agents/${id}/messages`, data);
    return response.data.data;
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`/api/agents/${id}`);
  },

  getPerformance: async (id: string): Promise<any> => {
    const response = await apiClient.get(`/api/agents/${id}/performance`);
    return response.data.data;
  },
};
