import { apiClient } from './client';

// ---------- Types ----------

export interface DailyStat {
  date: string;
  visitors: number;
  uniqueVisitors: number;
  signups: number;
  conversionRate: number;
}

export interface AnalyticsSummary {
  deploymentId: string;
  period: string;
  totalVisitors: number;
  uniqueVisitors: number;
  totalSignups: number;
  conversionRate: number;
  bounceRate: number;
  avgTimeOnPageSeconds: number;
  topReferralSources: Array<{ source: string; count: number }>;
  deviceBreakdown: { desktop: number; mobile: number; tablet: number };
  dailyStats: DailyStat[];
  trend: {
    visitorsChange: number;
    signupsChange: number;
    direction: 'up' | 'down' | 'flat';
  };
}

export interface UserAnalyticsDigest {
  period: string;
  totalVisitorsAcrossAll: number;
  totalSignupsAcrossAll: number;
  deployments: Array<{
    deploymentId: string;
    projectName: string;
    deploymentUrl: string;
    visitors: number;
    signups: number;
    conversionRate: number;
    trend: { visitorsChange: number; direction: 'up' | 'down' | 'flat' };
  }>;
}

// ---------- API Functions ----------

export async function getDeploymentAnalytics(
  deploymentId: string,
  period: string = '7d'
): Promise<AnalyticsSummary> {
  const response = await apiClient.get(`/api/lp-analytics/deployments/${deploymentId}/summary`, {
    params: { period },
  });
  return response.data;
}

export async function getUserAnalyticsDigest(
  period: string = '7d'
): Promise<UserAnalyticsDigest> {
  const response = await apiClient.get('/api/lp-analytics/user/digest', {
    params: { period },
  });
  return response.data;
}
