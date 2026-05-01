import { apiClient } from './client';

/**
 * Digital Office API Client
 * 
 * Handles all API calls for the Digital Office flow:
 * - Product analysis
 * - Office creation
 * - Office data fetching
 * - Autonomous mode control
 */

export interface AgentSuggestion {
  role: string;
  reason: string;
  priority: number;
  tools: string[];
  templateId?: string;
}

export interface TaskSuggestion {
  title: string;
  description: string;
  assignToRole: string;
  tool: string;
  priority: 'high' | 'medium' | 'low';
  estimatedMinutes: number;
}

export interface ProductAnalysisResult {
  productAnalysis: {
    productType: string;
    industry: string;
    complexity: 'low' | 'medium' | 'high';
    keywords: string[];
    confidence: number;
  };
  suggestedLayout: string;
  suggestedAgents: AgentSuggestion[];
  suggestedTasks: TaskSuggestion[];
}

export interface DigitalOfficeData {
  project: {
    id: string;
    name: string;
    description: string;
    dashboardLayout: string;
    productAnalysis: any;
    isAutonomous: boolean;
    autonomousCreditBudget: number | null;
    status: string;
    websiteUrl?: string | null;
    chatMode?: boolean;
  };
  agents: any[];
  tasks: any[];
  execution?: {
    id: string;
    status: string;
    stats: {
      estimatedCost?: number;
      tokensUsed?: number;
      totalNodes?: number;
      completedNodes?: number;
    };
  } | null;
}

export interface CreateOfficeResult {
  project: {
    id: string;
    name: string;
    dashboardLayout: string;
    productAnalysis: any;
  };
  agents: {
    id: string;
    name: string;
    role: string;
    color: string;
  }[];
  tasks: {
    id: string;
    title: string;
    status: string;
    priority: string;
  }[];
}

export const digitalOfficeApi = {
  /**
   * Analyze a product prompt without creating anything
   */
  analyze: async (prompt: string, workspaceId: string): Promise<ProductAnalysisResult> => {
    const response = await apiClient.post('/api/digital-office/analyze', {
      prompt,
      workspaceId,
    });
    return response.data.data;
  },

  /**
   * Refine a product prompt conversationally
   */
  refinePrompt: async (params: {
    prompt: string;
    workspaceId: string;
    history?: { role: 'user' | 'assistant', content: string }[];
  }): Promise<{
    needsMoreInfo: boolean;
    question?: string;
    gatheredInfo: Record<string, any>;
    isReady: boolean;
  }> => {
    const response = await apiClient.post('/api/digital-office/refine-prompt', params);
    return response.data.data;
  },

  /**
   * Create a Digital Office (project + agents + tasks)
   */
  create: async (params: {
    prompt: string;
    workspaceId: string;
    name?: string;
    layout?: string;
    agents?: AgentSuggestion[];
    tasks?: TaskSuggestion[];
    conversationContext?: {
      history: { role: 'user' | 'assistant', content: string }[];
      gatheredInfo: Record<string, any>;
    };
  }): Promise<CreateOfficeResult> => {
    const response = await apiClient.post('/api/digital-office/create', params);
    return response.data.data;
  },

  /**
   * Get Digital Office data for a project
   */
  getOffice: async (projectId: string): Promise<DigitalOfficeData> => {
    const response = await apiClient.get(`/api/digital-office/${projectId}/office`);
    return response.data.data;
  },

  /**
   * Toggle 24/7 autonomous mode
   */
  toggleAutonomous: async (projectId: string, enabled: boolean, creditBudget?: number): Promise<{
    isAutonomous: boolean;
    autonomousCreditBudget: number | null;
  }> => {
    const response = await apiClient.post(`/api/digital-office/${projectId}/toggle-autonomous`, {
      enabled,
      creditBudget,
    });
    return response.data.data;
  },

  /**
   * Run all pending tasks in the office
   */
  runAllTasks: async (projectId: string): Promise<{
    startedTasks: number;
    taskIds: string[];
  }> => {
    const response = await apiClient.post(`/api/digital-office/${projectId}/run-all-tasks`);
    return response.data.data;
  },

  /**
   * Get project outcomes (achievements, insights, deliverables)
   */
  getOutcomes: async (projectId: string): Promise<{
    achievements: {
      wireframes: any[];
      designs: any[];
      research: any[];
      charts: any[];
    };
    keyInsights: string[];
    summary: string;
    stats: {
      completedTasks: number;
      totalTasks: number;
      totalDeliverables: number;
    };
  }> => {
    const response = await apiClient.get(`/api/digital-office/${projectId}/outcomes`);
    return response.data.data;
  },
};
