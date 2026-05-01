import { apiClient } from './client';

export type MemoryType = 'project_insight' | 'task_pattern' | 'decision' | 'feedback' | 'best_practice';
export type MemoryCategory = 'ux_research' | 'design' | 'usability' | 'user_feedback' | 'metrics' | 'general';

export interface AgentMemory {
  id: string;
  agent: {
    id: string;
    name: string;
    role: string;
  };
  workspace: {
    id: string;
    name: string;
  };
  sourceProject?: {
    id: string;
    name: string;
  } | null;
  sourceTask?: {
    id: string;
    title: string;
  } | null;
  memoryType: MemoryType;
  title: string;
  content: string;
  summary?: string | null;
  category: MemoryCategory;
  tags: string[];
  relatedContext?: any | null;
  importance: number;
  confidence: number;
  accessCount: number;
  lastAccessedAt?: string | null;
  learningSource: 'automatic' | 'manual' | 'feedback' | 'approval';
  outcome?: any | null;
  createdAt: string;
  updatedAt: string;
  isArchived: boolean;
  archivedAt?: string | null;
}

export interface AgentMemoryWithScore extends AgentMemory {
  similarity?: number;
  relevance?: number;
}

export interface MemoryStats {
  totalMemories: number;
  byType: Record<MemoryType, number>;
  byCategory: Record<MemoryCategory, number>;
  avgImportance: number;
  avgConfidence: number;
  totalAccesses: number;
  recentLearnings: number;
}

export interface CreateMemoryRequest {
  agentId: string;
  memoryType: MemoryType;
  title: string;
  content: string;
  summary?: string;
  category: MemoryCategory;
  tags?: string[];
  importance?: number;
  confidence?: number;
  relatedContext?: any;
}

export interface SearchMemoriesRequest {
  agentId: string;
  query: string;
  memoryTypes?: MemoryType[];
  categories?: MemoryCategory[];
  tags?: string[];
  limit?: number;
  minSimilarity?: number;
}

export const memoriesApi = {
  /**
   * Get all memories for an agent
   */
  getAgentMemories: async (
    agentId: string,
    params?: {
      memoryType?: MemoryType;
      category?: MemoryCategory;
      limit?: number;
      offset?: number;
      includeArchived?: boolean;
    }
  ): Promise<{
    data: AgentMemory[];
    pagination: {
      total: number;
      limit: number;
      offset: number;
      hasMore: boolean;
    };
  }> => {
    const response = await apiClient.get(`/api/memories/agents/${agentId}`, { params });
    return response.data;
  },

  /**
   * Create a new memory manually
   */
  createMemory: async (data: CreateMemoryRequest): Promise<AgentMemory> => {
    const response = await apiClient.post('/api/memories', data);
    return response.data.data;
  },

  /**
   * Search memories semantically
   */
  searchMemories: async (data: SearchMemoriesRequest): Promise<AgentMemoryWithScore[]> => {
    const response = await apiClient.post('/api/memories/search', data);
    return response.data.data;
  },

  /**
   * Get a specific memory by ID
   */
  getMemory: async (memoryId: string): Promise<AgentMemory> => {
    const response = await apiClient.get(`/api/memories/${memoryId}`);
    return response.data.data;
  },

  /**
   * Update a memory (importance, tags, archive status)
   */
  updateMemory: async (
    memoryId: string,
    updates: {
      importance?: number;
      tags?: string[];
      isArchived?: boolean;
    }
  ): Promise<AgentMemory> => {
    const response = await apiClient.patch(`/api/memories/${memoryId}`, updates);
    return response.data.data;
  },

  /**
   * Delete a memory permanently
   */
  deleteMemory: async (memoryId: string): Promise<void> => {
    await apiClient.delete(`/api/memories/${memoryId}`);
  },

  /**
   * Get memory statistics for an agent
   */
  getAgentMemoryStats: async (agentId: string): Promise<MemoryStats> => {
    const response = await apiClient.get(`/api/memories/agents/${agentId}/stats`);
    return response.data.data;
  },

  /**
   * Archive old/low-relevance memories
   */
  archiveOldMemories: async (
    agentId: string,
    options?: {
      olderThanDays?: number;
      maxRelevanceThreshold?: number;
    }
  ): Promise<{ archivedCount: number }> => {
    const response = await apiClient.post(`/api/memories/agents/${agentId}/archive-old`, options);
    return response.data.data;
  },
};

