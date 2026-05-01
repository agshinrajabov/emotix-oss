import { apiClient } from './client';

interface OnboardingState {
  completed: boolean;
  currentStep: 'workspace' | 'agent' | 'project' | 'completed';
  completedSteps: {
    workspace: boolean;
    agent: boolean;
    project: boolean;
  };
  skipped: boolean;
  startedAt?: string;
  completedAt?: string;
}

interface OnboardingResponse {
  onboardingState: OnboardingState | null;
}

export const onboardingApi = {
  /**
   * Get user's onboarding state
   */
  async getState(): Promise<OnboardingResponse> {
    const response = await apiClient.get('/api/onboarding/state');
    return response.data;
  },

  /**
   * Complete an onboarding step
   */
  async completeStep(step: 'workspace' | 'agent' | 'project'): Promise<OnboardingResponse> {
    const response = await apiClient.post('/api/onboarding/complete-step', { step });
    return response.data;
  },

  /**
   * Skip onboarding
   */
  async skip(): Promise<OnboardingResponse> {
    const response = await apiClient.post('/api/onboarding/skip', {});
    return response.data;
  },

  /**
   * Reset onboarding (for testing)
   */
  async reset(): Promise<OnboardingResponse> {
    const response = await apiClient.post('/api/onboarding/reset', {});
    return response.data;
  },
};

