import { apiClient } from './client';

export interface UsageData {
  planTier: 'free' | 'starter' | 'pro';
  usage: {
    agents: {
      current: number;
      limit: number;
      percentage: number;
    };
    projects: {
      current: number;
      limit: number;
      percentage: number;
    };
    tasks: {
      current: number;
      limit: number;
      percentage: number;
    };
    chatMessages: {
      current: number;
      limit: number;
      percentage: number;
    };
  };
  periodStart: string;
  periodEnd: string;
}

/**
 * Get usage data for workspace
 */
export const getUsage = async (workspaceId: string): Promise<UsageData> => {
  const response = await apiClient.get(`/api/usage/${workspaceId}`);
  return response.data;
};

