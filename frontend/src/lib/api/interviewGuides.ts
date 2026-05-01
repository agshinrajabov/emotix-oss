import { apiClient } from './client';

export interface InterviewQuestionData {
  category: string;
  questionText: string;
  followUpPrompts: string[];
  estimatedMinutes: number;
  isRequired: boolean;
  orderIndex: number;
}

export interface InterviewGuideData {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  personaTarget: string | null;
  questions: InterviewQuestionData[];
  estimatedDurationMinutes: number;
  interviewType: string;
  status: string;
  createdAt: string;
}

export interface CreateGuideResponse {
  guide: InterviewGuideData;
  message: string;
}

export async function createInterviewGuide(
  projectId: string,
  options?: { personaDeliverableId?: string; interviewType?: string },
): Promise<CreateGuideResponse> {
  const { data } = await apiClient.post(`/projects/${projectId}/interview-guides`, options);
  return data;
}

export async function getInterviewGuide(guideId: string): Promise<{ guide: InterviewGuideData }> {
  const { data } = await apiClient.get(`/interview-guides/${guideId}`);
  return data;
}

export async function listInterviewGuides(
  projectId: string,
  filters?: { status?: string },
): Promise<{ guides: InterviewGuideData[] }> {
  const { data } = await apiClient.get(`/projects/${projectId}/interview-guides`, { params: filters });
  return data;
}
