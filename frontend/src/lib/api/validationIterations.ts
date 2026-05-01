import { apiClient } from './client';

export interface IterationData {
  id: string;
  projectId: string;
  iterationNumber: number;
  ideaDescription: string;
  status: 'running' | 'completed' | 'failed';
  summary: {
    competitorsFoundCount?: number;
    personaCount?: number;
    positioning?: string;
    comparisonToPrevious?: string | null;
  } | null;
  completedAt: string | null;
  createdAt: string;
}

export interface IterationsResponse {
  iterations: IterationData[];
}

export interface ReValidateResponse {
  iterationId: string;
  iterationNumber: number;
  executionId?: string;
  message: string;
}

export interface ComparisonSection {
  type: 'competitors' | 'market_size' | 'personas' | 'positioning';
  label: string;
  added?: string[];
  removed?: string[];
  unchanged?: string[];
  previous?: any;
  current?: any;
  previousCount?: number;
  currentCount?: number;
}

export interface IterationComparison {
  iterationA: { number: number; idea: string; summary: any };
  iterationB: { number: number; idea: string; summary: any };
  sections: ComparisonSection[];
}

export async function getIterations(projectId: string): Promise<IterationsResponse> {
  const { data } = await apiClient.get(`/projects/${projectId}/iterations`);
  return data;
}

export async function startReValidation(projectId: string, ideaDescription: string): Promise<ReValidateResponse> {
  const { data } = await apiClient.post(`/projects/${projectId}/re-validate`, { ideaDescription });
  return data;
}

export async function compareIterations(projectId: string, a: number, b: number): Promise<IterationComparison> {
  const { data } = await apiClient.get(`/projects/${projectId}/iterations/compare`, { params: { a, b } });
  return data;
}
