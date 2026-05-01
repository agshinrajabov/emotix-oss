import { apiClient } from './client';

export interface CompetitorAlertData {
  id: string;
  projectId: string;
  competitorName: string;
  competitorUrl: string | null;
  changeType: string;
  significance: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  description: string;
  sourceUrl: string | null;
  status: 'new' | 'viewed' | 'acknowledged' | 'dismissed';
  detectedAt: string;
  viewedAt: string | null;
  acknowledgedAt: string | null;
  createdAt: string;
}

export interface CompetitorAlertsResponse {
  alerts: CompetitorAlertData[];
  total: number;
  unreadCount: number;
}

interface AlertFilters {
  status?: string;
  significance?: string;
  limit?: number;
  offset?: number;
}

export async function getCompetitorAlerts(
  projectId: string,
  filters: AlertFilters = {}
): Promise<CompetitorAlertsResponse> {
  const response = await apiClient.get(`/api/projects/${projectId}/competitor-alerts`, {
    params: filters,
  });
  return response.data;
}

export async function updateAlertStatus(
  alertId: string,
  status: string
): Promise<CompetitorAlertData> {
  const response = await apiClient.patch(`/api/competitor-alerts/${alertId}/status`, { status });
  return response.data;
}

export async function triggerMonitoring(
  projectId: string
): Promise<{ message: string; newAlerts: number; alerts: CompetitorAlertData[] }> {
  const response = await apiClient.post(`/api/projects/${projectId}/monitor-competitors`);
  return response.data;
}
