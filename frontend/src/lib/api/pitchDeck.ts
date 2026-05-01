import { apiClient } from './client';

export interface PitchDeckContextUsed {
  hasMarketSize: boolean;
  hasCompetitors: boolean;
  hasPersonas: boolean;
  hasTraction: boolean;
  hasBusinessModel: boolean;
}

export interface GeneratePitchDeckResponse {
  taskId: string;
  message: string;
  contextUsed: PitchDeckContextUsed;
  estimatedFields: string[];
  isThinData: boolean;
}

export async function generatePitchDeck(projectId: string): Promise<GeneratePitchDeckResponse> {
  const { data } = await apiClient.post(`/projects/${projectId}/generate-pitch-deck`);
  return data;
}
