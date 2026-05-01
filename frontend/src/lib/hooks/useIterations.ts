import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getIterations,
  startReValidation,
  compareIterations,
  IterationsResponse,
  ReValidateResponse,
  IterationComparison,
} from '../api/validationIterations';

export function useIterations(projectId: string) {
  return useQuery<IterationsResponse>({
    queryKey: ['iterations', projectId],
    queryFn: () => getIterations(projectId),
    staleTime: 5 * 60 * 1000,
    enabled: !!projectId,
  });
}

export function useStartReValidation() {
  const queryClient = useQueryClient();

  return useMutation<ReValidateResponse, Error, { projectId: string; ideaDescription: string }>({
    mutationFn: ({ projectId, ideaDescription }) => startReValidation(projectId, ideaDescription),
    onSuccess: (_, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: ['iterations', projectId] });
    },
  });
}

export function useCompareIterations(projectId: string, a: number | null, b: number | null) {
  return useQuery<IterationComparison>({
    queryKey: ['iterations', 'compare', projectId, a, b],
    queryFn: () => compareIterations(projectId, a!, b!),
    enabled: !!projectId && a !== null && b !== null,
    staleTime: 10 * 60 * 1000,
  });
}
