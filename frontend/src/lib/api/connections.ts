import { apiClient } from './client';

export interface AgentConnection {
  id: string;
  workspace: { id: string };
  fromAgent: {
    id: string;
    name: string;
    role: string;
    position: { x: number; y: number; rotation: number };
  };
  toAgent: {
    id: string;
    name: string;
    role: string;
    position: { x: number; y: number; rotation: number };
  };
  connectionType: 'reports_to' | 'approval' | 'collaboration';
  description?: string | null;
  reason?: string | null;
  approvalMode?: 'smart' | 'force' | null;
  isActive: boolean;
  createdAt: string;
}

export const connectionApi = {
  /**
   * Get all connections for a workspace
   */
  getWorkspaceConnections: async (workspaceId: string): Promise<AgentConnection[]> => {
    const response = await apiClient.get(`/api/connections/workspace/${workspaceId}`);
    return response.data.data;
  },

  /**
   * Create a new connection between agents
   */
  createConnection: async (data: {
    workspaceId: string;
    fromAgentId: string;
    toAgentId: string;
    connectionType: 'reports_to' | 'approval' | 'collaboration';
    description?: string;
    reason?: string | null;
    approvalMode?: 'smart' | 'force' | null;
  }): Promise<AgentConnection> => {
    const response = await apiClient.post('/api/connections', data);
    return response.data.data;
  },

  /**
   * Update a connection
   */
  updateConnection: async (
    connectionId: string,
    data: {
      connectionType?: 'reports_to' | 'approval' | 'collaboration';
      reason?: string | null;
      approvalMode?: 'smart' | 'force' | null;
      isActive?: boolean;
    }
  ): Promise<AgentConnection> => {
    const response = await apiClient.patch(`/api/connections/${connectionId}`, data);
    return response.data.data;
  },

  /**
   * Delete a connection
   */
  deleteConnection: async (connectionId: string): Promise<void> => {
    await apiClient.delete(`/api/connections/${connectionId}`);
  },
};

