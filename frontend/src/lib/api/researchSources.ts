import { apiClient } from './client';

export interface ResearchSource {
  id: string;
  taskId: string;
  agentId: string;
  projectId: string;
  url: string;
  title: string;
  snippet: string;
  fullContent?: string;
  sourceType: string;
  relevanceScore?: number;
  metadata?: {
    domain?: string;
    author?: string;
    publishDate?: string;
    language?: string;
    keywords?: string[];
    searchQuery?: string;
    position?: number;
    [key: string]: any;
  };
  accessedAt: string;
  updatedAt: string;
  agent?: {
    id: string;
    name: string;
    role: string;
  };
  task?: {
    id: string;
    title: string;
  };
}

export interface ResearchSourcesResponse {
  data: ResearchSource[];
  count: number;
  total?: number;
  limit?: number;
  offset?: number;
}

export const researchSourceApi = {
  /**
   * Get all research sources for a task
   */
  getTaskSources: async (taskId: string): Promise<ResearchSource[]> => {
    const response = await apiClient.get<ResearchSourcesResponse>(
      `/api/research-sources/task/${taskId}`
    );
    return response.data.data;
  },

  /**
   * Get all research sources for a project
   */
  getProjectSources: async (projectId: string): Promise<ResearchSource[]> => {
    const response = await apiClient.get<ResearchSourcesResponse>(
      `/api/research-sources/project/${projectId}`
    );
    return response.data.data;
  },

  /**
   * Get all research sources for a workspace
   */
  getWorkspaceSources: async (
    workspaceId: string,
    params?: { limit?: number; offset?: number }
  ): Promise<ResearchSourcesResponse> => {
    const response = await apiClient.get<ResearchSourcesResponse>(
      `/api/research-sources/workspace/${workspaceId}`,
      { params }
    );
    return response.data;
  },

  /**
   * Get a specific research source by ID
   */
  getSource: async (sourceId: string): Promise<ResearchSource> => {
    const response = await apiClient.get<{ data: ResearchSource }>(
      `/api/research-sources/${sourceId}`
    );
    return response.data.data;
  },
};

