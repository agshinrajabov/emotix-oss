import { apiClient } from './client';

export interface AgentToolInfo {
  name: string;
  description: string;
  category: 'research' | 'design' | 'collaboration' | 'analysis' | 'custom';
  roles: string[];
  isDefault: boolean;
  isEnabled: boolean;
  customConfig?: any;
  notes?: string;
  customToolId?: string;
}

export interface AgentToolsResponse {
  agent: {
    id: string;
    name: string;
    role: string;
  };
  tools: AgentToolInfo[];
  totalTools: number;
  enabledTools: number;
}

export const agentToolsApi = {
  /**
   * Get all tools for an agent
   */
  async getAgentTools(agentId: string): Promise<AgentToolsResponse> {
    const response = await apiClient.get(`/api/agent-tools/${agentId}`);
    return response.data.data;
  },

  /**
   * Toggle tool on/off for an agent
   */
  async toggleTool(agentId: string, toolName: string, isEnabled: boolean) {
    const response = await apiClient.post(`/api/agent-tools/${agentId}/toggle`, {
      toolName,
      isEnabled,
    });
    return response.data.data;
  },

  /**
   * Update tool configuration/notes
   */
  async configureTool(agentId: string, toolName: string, config: {
    customConfig?: any;
    notes?: string;
  }) {
    const response = await apiClient.put(`/api/agent-tools/${agentId}/configure`, {
      toolName,
      ...config,
    });
    return response.data.data;
  },

  /**
   * Get all available tools in the system
   */
  async getAvailableTools() {
    const response = await apiClient.get('/api/agent-tools/available/all');
    return response.data.data;
  },
};

