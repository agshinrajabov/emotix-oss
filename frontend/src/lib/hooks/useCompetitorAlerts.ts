'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getCompetitorAlerts,
  updateAlertStatus,
  triggerMonitoring,
  type CompetitorAlertsResponse,
} from '../api/competitorAlerts';

interface AlertFilters {
  status?: string;
  significance?: string;
  limit?: number;
}

export function useCompetitorAlerts(projectId: string | undefined, filters: AlertFilters = {}) {
  return useQuery<CompetitorAlertsResponse>({
    queryKey: ['competitor-alerts', projectId, filters],
    queryFn: () => getCompetitorAlerts(projectId!, filters),
    enabled: !!projectId,
    staleTime: 10 * 60 * 1000, // 10 minutes
  });
}

export function useUpdateAlertStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ alertId, status }: { alertId: string; status: string }) =>
      updateAlertStatus(alertId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['competitor-alerts'] });
    },
  });
}

export function useTriggerMonitoring() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (projectId: string) => triggerMonitoring(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['competitor-alerts'] });
    },
  });
}
