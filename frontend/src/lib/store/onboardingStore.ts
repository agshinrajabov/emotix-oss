import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { onboardingApi } from '../api/onboarding';

export interface OnboardingState {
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

interface OnboardingStore {
  // State
  state: OnboardingState | null;
  showWizard: boolean;
  showChecklist: boolean;
  loading: boolean;

  // Actions
  fetchState: () => Promise<void>;
  completeStep: (step: 'workspace' | 'agent' | 'project') => Promise<void>;
  skipOnboarding: () => Promise<void>;
  resetOnboarding: () => Promise<void>;
  setShowWizard: (show: boolean) => void;
  setShowChecklist: (show: boolean) => void;
}

export const useOnboarding = create<OnboardingStore>()(
  persist(
    (set, _get) => ({
      // Initial state
      state: null,
      showWizard: false,
      showChecklist: true,
      loading: false,

      // Fetch onboarding state from API
      fetchState: async () => {
        try {
          set({ loading: true });
          
          const { onboardingState } = await onboardingApi.getState();
          
          set({ 
            state: onboardingState,
            // Show wizard only if onboarding not completed
            showWizard: onboardingState ? !onboardingState.completed && !onboardingState.skipped : false,
            loading: false,
          });
        } catch (error) {
          console.error('❌ Error fetching onboarding state:', error);
          set({ loading: false });
        }
      },

      // Complete a step
      completeStep: async (step: 'workspace' | 'agent' | 'project') => {
        try {
          set({ loading: true });

          const { onboardingState } = await onboardingApi.completeStep(step);
          
          set({ 
            state: onboardingState,
            // Hide wizard if all complete
            showWizard: onboardingState ? !onboardingState.completed : true,
            loading: false,
          });
        } catch (error) {
          console.error('❌ Error completing step:', error);
          set({ loading: false });
          throw error;
        }
      },

      // Skip onboarding
      skipOnboarding: async () => {
        try {
          set({ loading: true });

          const { onboardingState } = await onboardingApi.skip();
          
          set({ 
            state: onboardingState,
            showWizard: false,
            showChecklist: false,
            loading: false,
          });
        } catch (error) {
          console.error('❌ Error skipping onboarding:', error);
          set({ loading: false });
          throw error;
        }
      },

      // Reset onboarding (for testing)
      resetOnboarding: async () => {
        try {
          set({ loading: true });

          const { onboardingState } = await onboardingApi.reset();
          
          set({ 
            state: onboardingState,
            showWizard: true,
            showChecklist: true,
            loading: false,
          });
        } catch (error) {
          console.error('❌ Error resetting onboarding:', error);
          set({ loading: false });
          throw error;
        }
      },

      // UI controls
      setShowWizard: (show: boolean) => set({ showWizard: show }),
      setShowChecklist: (show: boolean) => set({ showChecklist: show }),
    }),
    {
      name: 'emotix-onboarding',
      partialize: (state) => ({
        // Only persist UI preferences, not the state (that comes from API)
        showChecklist: state.showChecklist,
      }),
    }
  )
);

