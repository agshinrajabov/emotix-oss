'use client';

import { useQuery } from '@tanstack/react-query';
import {
  getDeploymentAnalytics,
  getUserAnalyticsDigest,
  type AnalyticsSummary,
  type UserAnalyticsDigest,
} from '../api/landingPageAnalytics';

export function useDeploymentAnalytics(deploymentId: string | undefined, period: string = '7d') {
  return useQuery<AnalyticsSummary>({
    queryKey: ['deployment-analytics', deploymentId, period],
    queryFn: () => getDeploymentAnalytics(deploymentId!, period),
    enabled: !!deploymentId,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

export function useUserAnalyticsDigest(period: string = '7d') {
  return useQuery<UserAnalyticsDigest>({
    queryKey: ['user-analytics-digest', period],
    queryFn: () => getUserAnalyticsDigest(period),
    staleTime: 5 * 60 * 1000,
  });
}
