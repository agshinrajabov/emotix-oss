import { apiClient } from './client';

export interface AnalyticsData {
  overview: {
    totalAgents: number;
    totalProjects: number;
    totalTasks: number;
    activeTasks: number;
  };
  taskMetrics: {
    totalTasks: number;
    completedTasks: number;
    inProgressTasks: number;
    pendingTasks: number;
    blockedTasks: number;
    pendingApprovalTasks: number;
    completionRate: number;
    avgCompletionTimeMs: number;
    avgCompletionTimeHours: number;
    statusBreakdown: {
      completed: number;
      in_progress: number;
      pending: number;
      blocked: number;
      pending_approval: number;
    };
    priorityBreakdown: {
      urgent: number;
      high: number;
      medium: number;
      low: number;
    };
  };
  agentMetrics: Array<{
    agentId: string;
    agentName: string;
    role: string;
    seniorityLevel: string;
    tasksAssigned: number;
    tasksCompleted: number;
    successRate: number;
    avgCompletionTimeMs: number;
    avgCompletionTimeHours: number;
    totalTokensUsed: number;
    totalCost: number;
    efficiencyScore: number;
  }>;
  costMetrics: {
    totalTokens: number;
    totalCost: number;
    avgCostPerTask: number;
    avgTokensPerTask: number;
    modelBreakdown: Record<string, { tokens: number; cost: number; count: number }>;
    totalActions: number;
  };
  qualityMetrics: {
    avgQualityScore: number;
    totalEvaluated: number;
    qualityLevels: {
      excellent: number;
      acceptable: number;
      poor: number;
    };
    excellentRate: number;
  };
  timelineData: Array<{
    date: string;
    tasksCreated: number;
    tasksCompleted: number;
    tasksInProgress: number;
  }>;
  researchMetrics: {
    totalSources: number;
    uniqueDomains: number;
    sourceTypeBreakdown: Record<string, number>;
    topDomains: Array<{ domain: string; count: number }>;
  };
}

export const analyticsApi = {
  /**
   * Get workspace analytics
   */
  getWorkspaceAnalytics: async (
    workspaceId: string,
    dateRange?: { startDate: string; endDate: string }
  ): Promise<AnalyticsData> => {
    const params = dateRange
      ? { startDate: dateRange.startDate, endDate: dateRange.endDate }
      : {};

    const response = await apiClient.get<{ data: AnalyticsData }>(
      `/api/analytics/workspace/${workspaceId}`,
      { params }
    );

    return response.data.data;
  },

  /**
   * Get project analytics
   */
  getProjectAnalytics: async (
    projectId: string,
    dateRange?: { startDate: string; endDate: string }
  ): Promise<AnalyticsData> => {
    const params = dateRange
      ? { startDate: dateRange.startDate, endDate: dateRange.endDate }
      : {};

    const response = await apiClient.get<{ data: AnalyticsData }>(
      `/api/analytics/project/${projectId}`,
      { params }
    );

    return response.data.data;
  },

  /**
   * Export project analytics as CSV
   */
  exportProjectAnalytics: async (projectId: string): Promise<Blob> => {
    const response = await apiClient.get(
      `/api/analytics/project/${projectId}/export`,
      {
        responseType: 'blob',
      }
    );

    return response.data;
  },
};

