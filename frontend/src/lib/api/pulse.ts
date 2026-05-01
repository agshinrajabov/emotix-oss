import { apiClient } from './client';

export interface PulseData {
  id: string;
  projectId: string;
  weekNumber: number;
  year: number;
  healthScore: number;
  healthTrend: 'improving' | 'stable' | 'declining';
  insights: Array<{
    id: string;
    type: 'positive' | 'warning' | 'opportunity' | 'neutral';
    title: string;
    description: string;
    source: 'internal' | 'competitor' | 'market' | 'analytics';
    priority: number;
    createdAt: string;
  }>;
  suggestedTasks: Array<{
    id: string;
    title: string;
    description: string;
    assignToRole: string;
    tool: string;
    priority: 'high' | 'medium' | 'low';
    estimatedCredits: number;
    status: 'pending' | 'approved' | 'dismissed' | 'executed';
    approvedAt?: string;
    executedAt?: string;
    resultTaskId?: string;
  }>;
  metrics?: {
    traffic?: {
      totalUsers: number;
      totalSessions: number;
      totalPageviews: number;
      bounceRate: number;
      changeFromLastWeek?: number;
    };
  };
  emailSentAt: string | null;
  viewedAt: string | null;
  tasksApproved: number;
  tasksDismissed: number;
  createdAt: string;
}

export async function getLatestPulse(projectId: string): Promise<PulseData | null> {
  try {
    const response = await apiClient.get(`/api/projects/${projectId}/pulse`);
    return response.data;
  } catch (err: any) {
    if (err?.response?.status === 404) return null;
    throw err;
  }
}

export async function getPulseHistory(
  projectId: string,
  limit: number = 12
): Promise<{ pulses: PulseData[]; total: number; hasMore: boolean }> {
  const response = await apiClient.get(`/api/projects/${projectId}/pulse/history`, {
    params: { limit },
  });
  return response.data;
}

export async function generatePulse(projectId: string): Promise<PulseData> {
  const response = await apiClient.post(`/api/projects/${projectId}/pulse/generate`);
  return response.data.pulse;
}

export async function approveSuggestedTask(
  pulseId: string,
  taskId: string
): Promise<{ success: boolean; taskId?: string; error?: string }> {
  const response = await apiClient.post(`/api/pulse/${pulseId}/tasks/${taskId}/approve`);
  return response.data;
}

export async function dismissSuggestedTask(
  pulseId: string,
  taskId: string
): Promise<{ success: boolean; error?: string }> {
  const response = await apiClient.post(`/api/pulse/${pulseId}/tasks/${taskId}/dismiss`);
  return response.data;
}
