'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Bot, 
  FolderKanban, 
  ListTodo, 
  Sparkles,
  CheckCircle2,
  ArrowRight,
  X,
  Rocket,
  Zap,
} from 'lucide-react';
import { useOnboarding } from '@/lib/store/onboardingStore';

// Design System Colors
const COLORS = {
  surfacePure: '#ffffff',
  surfaceLv1: '#f8f8f8',
  textPrimary: '#0f1013',
  textSecondary: '#636466',
  textTertiary: '#939395',
  strokeSecondary: '#e7e7e9',
  bluePrimary: '#6172f3',
  blueLight: '#e0eaff',
  blueDark: '#3538cd',
  success: '#10b981',
  successLight: '#d1fae5',
  warning: '#f59e0b',
  warningLight: '#fef3c7',
};

interface OnboardingWizardProps {
  onCreateAgent: () => void;
  onCreateProject: () => void;
  onCreateTask?: () => void;
  agentsCount: number;
  projectsCount: number;
  tasksCount: number;
}

interface Step {
  id: 'agent' | 'project' | 'task';
  number: number;
  title: string;
  description: string;
  icon: typeof Bot;
  action: string;
  tip: string;
  completed: boolean;
}

export function OnboardingWizard({ 
  onCreateAgent, 
  onCreateProject,
  onCreateTask,
  agentsCount,
  projectsCount,
  tasksCount,
}: OnboardingWizardProps) {
  const { state, skipOnboarding, completeStep, fetchState } = useOnboarding();
  const [isMinimized, setIsMinimized] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [celebrationStep, setCelebrationStep] = useState<string | null>(null);
  const [hasShownCelebration, setHasShownCelebration] = useState<Record<string, boolean>>({});

  // Fetch onboarding state on mount
  useEffect(() => {
    fetchState();
  }, [fetchState]);

  // Determine completed steps based on actual data
  const hasAgent = agentsCount > 0;
  const hasProject = projectsCount > 0;
  const hasTask = tasksCount > 0;

  // If all steps are already complete on first load, don't show wizard at all
  const allCompleted = hasAgent && hasProject && hasTask;

  // Auto-complete steps when conditions are met (with celebration)
  useEffect(() => {
    if (hasAgent && state && !state.completedSteps?.agent && !hasShownCelebration.agent) {
      completeStep('agent');
      // Only show celebration if this just happened (not on initial load)
      if (!allCompleted) {
        setCelebrationStep('agent');
        setShowCelebration(true);
        setHasShownCelebration(prev => ({ ...prev, agent: true }));
        setTimeout(() => setShowCelebration(false), 2000);
      }
    }
  }, [hasAgent, state, completeStep, hasShownCelebration.agent, allCompleted]);

  useEffect(() => {
    if (hasProject && state && !state.completedSteps?.project && !hasShownCelebration.project) {
      completeStep('project');
      if (!allCompleted) {
        setCelebrationStep('project');
        setShowCelebration(true);
        setHasShownCelebration(prev => ({ ...prev, project: true }));
        setTimeout(() => setShowCelebration(false), 2000);
      }
    }
  }, [hasProject, state, completeStep, hasShownCelebration.project, allCompleted]);

  // Also auto-complete task step (though wizard will hide anyway)
  useEffect(() => {
    if (hasTask && state && !hasShownCelebration.task) {
      if (!allCompleted) {
        setCelebrationStep('task');
        setShowCelebration(true);
        setHasShownCelebration(prev => ({ ...prev, task: true }));
        setTimeout(() => setShowCelebration(false), 2000);
      }
    }
  }, [hasTask, state, hasShownCelebration.task, allCompleted]);

  // Don't show if:
  // 1. State not loaded yet (wait for it)
  // 2. Onboarding completed in backend
  // 3. User skipped onboarding
  // 4. User already has all data (agents + projects + tasks)
  if (!state) {
    return null; // Wait for state to load
  }
  
  if (state.completed || state.skipped || allCompleted) {
    return null;
  }

  const steps: Step[] = [
    {
      id: 'agent',
      number: 1,
      title: 'Create Your First AI Agent',
      description: 'AI agents are your virtual teammates. They can research, analyze, and create deliverables.',
      icon: Bot,
      action: 'Create Agent',
      tip: '💡 Try creating a "UX Researcher" or "Product Designer" agent',
      completed: hasAgent,
    },
    {
      id: 'project',
      number: 2,
      title: 'Create a Project',
      description: 'Projects organize your research work. Add context about what you\'re building.',
      icon: FolderKanban,
      action: 'Create Project',
      tip: '💡 Name it after your product or feature, e.g., "Mobile App Redesign"',
      completed: hasProject,
    },
    {
      id: 'task',
      number: 3,
      title: 'Assign a Task',
      description: 'Tasks are the work your agents do. They\'ll create deliverables like reports and wireframes.',
      icon: ListTodo,
      action: 'Create Task',
      tip: '💡 Start with "User Interview Analysis" or "Competitor Research"',
      completed: hasTask,
    },
  ];

  const currentStepIndex = steps.findIndex(s => !s.completed);
  const completedCount = steps.filter(s => s.completed).length;
  const progress = (completedCount / steps.length) * 100;

  const handleStepAction = (stepId: string) => {
    if (stepId === 'agent') onCreateAgent();
    else if (stepId === 'project') onCreateProject();
    else if (stepId === 'task' && onCreateTask) onCreateTask();
  };

  const handleSkip = async () => {
    await skipOnboarding();
  };

  // Minimized view
  if (isMinimized) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          zIndex: 1000,
        }}
      >
        <button
          onClick={() => setIsMinimized(false)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '12px 20px',
            backgroundColor: COLORS.bluePrimary,
            color: COLORS.surfacePure,
            borderRadius: '12px',
            border: 'none',
            cursor: 'pointer',
            boxShadow: '0 4px 20px rgba(97, 114, 243, 0.3)',
            fontFamily: 'Inter, sans-serif',
            fontSize: '14px',
            fontWeight: 500,
          }}
        >
          <Rocket style={{ width: '18px', height: '18px' }} />
          Getting Started ({completedCount}/{steps.length})
          <div
            style={{
              width: '40px',
              height: '4px',
              backgroundColor: 'rgba(255,255,255,0.3)',
              borderRadius: '2px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${progress}%`,
                height: '100%',
                backgroundColor: COLORS.surfacePure,
                borderRadius: '2px',
                transition: 'width 0.3s ease',
              }}
            />
          </div>
        </button>
      </motion.div>
    );
  }

  return (
    <>
      {/* Celebration Overlay */}
      <AnimatePresence>
        {showCelebration && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(97, 114, 243, 0.1)',
              zIndex: 1001,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
            }}
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '16px',
              }}
            >
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 0.5 }}
              >
                <CheckCircle2 style={{ width: '80px', height: '80px', color: COLORS.success }} />
              </motion.div>
              <span style={{ fontSize: '24px', fontWeight: 600, color: COLORS.textPrimary }}>
                {celebrationStep === 'agent' && '🎉 First Agent Created!'}
                {celebrationStep === 'project' && '🎉 Project Created!'}
                {celebrationStep === 'task' && '🎉 Task Assigned!'}
              </span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Wizard Card */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          width: '420px',
          backgroundColor: COLORS.surfacePure,
          borderRadius: '16px',
          boxShadow: '0 8px 40px rgba(0,0,0,0.12), 0 0 0 1px rgba(0,0,0,0.05)',
          zIndex: 1000,
          overflow: 'hidden',
          fontFamily: 'Inter, sans-serif',
        }}
      >
        {/* Header */}
        <div
          style={{
            background: `linear-gradient(135deg, ${COLORS.bluePrimary} 0%, ${COLORS.blueDark} 100%)`,
            padding: '20px 24px',
            color: COLORS.surfacePure,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Sparkles style={{ width: '24px', height: '24px' }} />
              <h3 style={{ fontSize: '18px', fontWeight: 600, margin: 0 }}>
                Getting Started
              </h3>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={() => setIsMinimized(true)}
                style={{
                  background: 'rgba(255,255,255,0.2)',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  color: COLORS.surfacePure,
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 500,
                }}
              >
                Minimize
              </button>
              <button
                onClick={handleSkip}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: '6px',
                  color: 'rgba(255,255,255,0.7)',
                  cursor: 'pointer',
                }}
                title="Skip tutorial"
              >
                <X style={{ width: '18px', height: '18px' }} />
              </button>
            </div>
          </div>
          
          {/* Progress Bar */}
          <div style={{ marginBottom: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
              <span style={{ fontSize: '13px', opacity: 0.9 }}>Your Progress</span>
              <span style={{ fontSize: '13px', fontWeight: 600 }}>{completedCount}/{steps.length} completed</span>
            </div>
            <div
              style={{
                height: '6px',
                backgroundColor: 'rgba(255,255,255,0.2)',
                borderRadius: '3px',
                overflow: 'hidden',
              }}
            >
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.5, ease: 'easeOut' }}
                style={{
                  height: '100%',
                  backgroundColor: COLORS.surfacePure,
                  borderRadius: '3px',
                }}
              />
            </div>
          </div>
        </div>

        {/* Steps List */}
        <div style={{ padding: '20px 24px' }}>
          {steps.map((step, index) => {
            const Icon = step.icon;
            const isActive = currentStepIndex === index;
            const isCompleted = step.completed;
            const isLocked = index > currentStepIndex && !isCompleted;

            return (
              <motion.div
                key={step.id}
                initial={false}
                animate={{
                  backgroundColor: isActive ? COLORS.blueLight : 'transparent',
                  scale: isActive ? 1 : 1,
                }}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '16px',
                  padding: '16px',
                  borderRadius: '12px',
                  marginBottom: index < steps.length - 1 ? '8px' : 0,
                  opacity: isLocked ? 0.5 : 1,
                  transition: 'all 0.2s ease',
                }}
              >
                {/* Step Number/Icon */}
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '12px',
                    backgroundColor: isCompleted 
                      ? COLORS.successLight 
                      : isActive 
                        ? COLORS.bluePrimary 
                        : COLORS.surfaceLv1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {isCompleted ? (
                    <CheckCircle2 style={{ width: '22px', height: '22px', color: COLORS.success }} />
                  ) : (
                    <Icon style={{ 
                      width: '22px', 
                      height: '22px', 
                      color: isActive ? COLORS.surfacePure : COLORS.textTertiary 
                    }} />
                  )}
                </div>

                {/* Step Content */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 600,
                        color: isActive ? COLORS.bluePrimary : COLORS.textTertiary,
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                      }}
                    >
                      Step {step.number}
                    </span>
                    {isCompleted && (
                      <span
                        style={{
                          fontSize: '11px',
                          color: COLORS.success,
                          fontWeight: 500,
                        }}
                      >
                        ✓ Done
                      </span>
                    )}
                  </div>
                  <h4
                    style={{
                      fontSize: '15px',
                      fontWeight: 600,
                      color: COLORS.textPrimary,
                      margin: '0 0 4px 0',
                    }}
                  >
                    {step.title}
                  </h4>
                  {isActive && !isCompleted && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      transition={{ duration: 0.3 }}
                    >
                      <p
                        style={{
                          fontSize: '13px',
                          color: COLORS.textSecondary,
                          margin: '0 0 12px 0',
                          lineHeight: 1.5,
                        }}
                      >
                        {step.description}
                      </p>
                      <p
                        style={{
                          fontSize: '12px',
                          color: COLORS.textTertiary,
                          margin: '0 0 12px 0',
                          fontStyle: 'italic',
                        }}
                      >
                        {step.tip}
                      </p>
                      <button
                        onClick={() => handleStepAction(step.id)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '10px 20px',
                          backgroundColor: COLORS.bluePrimary,
                          color: COLORS.surfacePure,
                          border: 'none',
                          borderRadius: '8px',
                          fontSize: '14px',
                          fontWeight: 500,
                          cursor: 'pointer',
                          transition: 'all 0.2s',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = COLORS.blueDark;
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = COLORS.bluePrimary;
                        }}
                      >
                        {step.action}
                        <ArrowRight style={{ width: '16px', height: '16px' }} />
                      </button>
                    </motion.div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: `1px solid ${COLORS.strokeSecondary}`,
            backgroundColor: COLORS.surfaceLv1,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: COLORS.blueLight,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Zap style={{ width: '16px', height: '16px', color: COLORS.bluePrimary }} />
            </div>
            <p
              style={{
                fontSize: '12px',
                color: COLORS.textSecondary,
                margin: 0,
                lineHeight: 1.4,
              }}
            >
              <strong>Pro tip:</strong> Once you create a task, your AI agents will automatically 
              start working and generate deliverables!
            </p>
          </div>
        </div>
      </motion.div>
    </>
  );
}

