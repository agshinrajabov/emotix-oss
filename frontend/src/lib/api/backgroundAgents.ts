import { apiClient } from './client';

export type BackgroundAgentType = 'project_monitor' | 'market_researcher' | 'competitor_analyzer' | 'trend_detector';
export type BackgroundAgentStatus = 'active' | 'paused' | 'disabled';

export interface BackgroundAgent {
  id: string;
  workspaceId: string;
  type: BackgroundAgentType;
  name: string;
  description: string;
  status: BackgroundAgentStatus;
  schedule: string;
  config: {
    scope: {
      projectIds?: string[];
      includeAllProjects?: boolean;
      taskTypes?: string[];
    };
    frequency: {
      maxJobsPerDay?: number;
      minHoursBetweenJobs?: number;
    };
    permissions: {
      canCreateTasks?: boolean;
      canUpdateTasks?: boolean;
      canSendNotifications?: boolean;
      requiresApproval?: boolean;
    };
    costLimits: {
      maxTokensPerJob?: number;
      maxCostPerDay?: number;
    };
    notifications: {
      email?: boolean;
      inApp?: boolean;
      slack?: boolean;
    };
  };
  stats?: {
    totalJobsRun?: number;
    lastJobRunAt?: string;
    lastJobStatus?: 'success' | 'failed' | 'partial';
    totalTasksCreated?: number;
    totalInsightsGenerated?: number;
    totalTokensUsed?: number;
    totalCostUSD?: number;
    avgJobDurationMs?: number;
  };
  lastJobResult?: {
    startedAt?: string;
    completedAt?: string;
    status?: 'success' | 'failed' | 'partial';
    summary?: string;
    insights?: string[];
    tasksCreated?: number;
    tokensUsed?: number;
    costUSD?: number;
    error?: string;
  };
  nextRunAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAgentPayload {
  type: BackgroundAgentType;
  config?: Partial<BackgroundAgent['config']>;
}

/**
 * Get all background agents for a workspace
 */
export const getWorkspaceBackgroundAgents = async (workspaceId: string): Promise<BackgroundAgent[]> => {
  const response = await apiClient.get(`/api/background-agents/workspace/${workspaceId}`);
  return response.data.data;
};

/**
 * Create a new background agent
 */
export const createBackgroundAgent = async (
  workspaceId: string,
  payload: CreateAgentPayload
): Promise<BackgroundAgent> => {
  const response = await apiClient.post(`/api/background-agents/workspace/${workspaceId}`, payload);
  return response.data.data;
};

/**
 * Pause a background agent
 */
export const pauseBackgroundAgent = async (agentId: string): Promise<BackgroundAgent> => {
  const response = await apiClient.patch(`/api/background-agents/${agentId}/pause`);
  return response.data.data;
};

/**
 * Resume a paused background agent
 */
export const resumeBackgroundAgent = async (agentId: string): Promise<BackgroundAgent> => {
  const response = await apiClient.patch(`/api/background-agents/${agentId}/resume`);
  return response.data.data;
};

/**
 * Delete a background agent
 */
export const deleteBackgroundAgent = async (agentId: string): Promise<void> => {
  await apiClient.delete(`/api/background-agents/${agentId}`);
};

/**
 * Manually execute a background agent (for testing)
 */
export const executeBackgroundAgent = async (agentId: string): Promise<any> => {
  const response = await apiClient.post(`/api/background-agents/${agentId}/execute`);
  return response.data.data;
};

