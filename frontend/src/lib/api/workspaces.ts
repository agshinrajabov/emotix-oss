import { apiClient } from './client';
import type { Workspace, Agent } from '@/types';

export const workspaceApi = {
  getAll: async (): Promise<Workspace[]> => {
    const response = await apiClient.get('/api/workspaces');
    return response.data.data;
  },

  getById: async (id: string): Promise<Workspace> => {
    const response = await apiClient.get(`/api/workspaces/${id}`);
    return response.data.data;
  },

  create: async (data: {
    name: string;
    description?: string;
    backgroundTheme?: string;
  }): Promise<Workspace> => {
    const response = await apiClient.post('/api/workspaces', data);
    return response.data.data;
  },

  createAgent: async (
    workspaceId: string,
    data: {
      name: string;
      role: string;
      seniorityLevel: string;
      // ✅ NEW: Simplified appearance
      color?: string;
      profilePicture?: string | null;
      // ⚠️ DEPRECATED: Keep for backward compatibility
      avatarConfig?: any;
      position?: any;
      personalityTraits?: any;
      skills?: string[];
      reportsToId?: string | null;
      selectedTools?: { [toolName: string]: boolean };
    }
  ): Promise<Agent> => {
    const response = await apiClient.post(
      `/api/workspaces/${workspaceId}/agents`,
      { ...data, workspaceId }
    );
    return response.data.data;
  },

  getAgents: async (workspaceId: string): Promise<Agent[]> => {
    const response = await apiClient.get(`/api/workspaces/${workspaceId}/agents`);
    return response.data.data;
  },

  getProjects: async (workspaceId: string): Promise<any[]> => {
    const response = await apiClient.get(`/api/workspaces/${workspaceId}/projects`);
    return response.data.data;
  },

  getMessages: async (workspaceId: string, params?: { limit?: number; offset?: number }): Promise<any[]> => {
    const response = await apiClient.get(`/api/workspaces/${workspaceId}/messages`, { params });
    return response.data.data;
  },

  getActions: async (workspaceId: string, params?: { limit?: number; offset?: number }): Promise<any[]> => {
    const response = await apiClient.get(`/api/workspaces/${workspaceId}/actions`, { params });
    return response.data.data;
  },
  
  getAuditLogs: async (workspaceId: string, params?: { limit?: number; offset?: number }): Promise<any[]> => {
    const response = await apiClient.get(`/api/workspaces/${workspaceId}/audit-logs`, { params });
    return response.data.data;
  },

  deleteProject: async (projectId: string): Promise<void> => {
    await apiClient.delete(`/api/projects/${projectId}`);
  },
};
