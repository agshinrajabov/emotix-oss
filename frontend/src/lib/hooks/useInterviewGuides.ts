import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listInterviewGuides,
  getInterviewGuide,
  createInterviewGuide,
  InterviewGuideData,
  CreateGuideResponse,
} from '../api/interviewGuides';

export function useInterviewGuides(projectId: string) {
  return useQuery<{ guides: InterviewGuideData[] }>({
    queryKey: ['interviewGuides', projectId],
    queryFn: () => listInterviewGuides(projectId),
    staleTime: 5 * 60 * 1000,
    enabled: !!projectId,
  });
}

export function useInterviewGuide(guideId: string | null) {
  return useQuery<{ guide: InterviewGuideData }>({
    queryKey: ['interviewGuide', guideId],
    queryFn: () => getInterviewGuide(guideId!),
    enabled: !!guideId,
  });
}

export function useCreateInterviewGuide() {
  const queryClient = useQueryClient();

  return useMutation<
    CreateGuideResponse,
    Error,
    { projectId: string; options?: { personaDeliverableId?: string; interviewType?: string } }
  >({
    mutationFn: ({ projectId, options }) => createInterviewGuide(projectId, options),
    onSuccess: (_, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: ['interviewGuides', projectId] });
    },
  });
}
