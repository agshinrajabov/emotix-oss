'use client';

import React, { useState, useEffect } from 'react';
import { apiClient } from '@/lib/api/client';
import { Palette, Layers, FileText, Rocket, ClipboardList } from 'lucide-react';

interface MVPStep {
  step: string;
  title: string;
  description: string;
  status: 'available' | 'completed' | 'locked' | 'in-progress';
  completedAt: string | null;
}

interface MVPBuilderProps {
  projectId: string;
  onStepStart?: (step: string, prompt: string, displayContent?: string) => void;
}

const STEP_ICONS: Record<string, React.ReactNode> = {
  design: <Palette size={16} />,
  architecture: <Layers size={16} />,
  landing: <FileText size={16} />,
  deploy: <Rocket size={16} />,
};

const STATUS_STYLES: Record<string, { bg: string; border: string; text: string }> = {
  available: { bg: 'rgba(97,114,243,0.06)', border: 'var(--accent)', text: 'var(--accent)' },
  completed: { bg: 'rgba(34,197,94,0.06)', border: '#22c55e', text: '#22c55e' },
  locked: { bg: 'var(--paper)', border: 'var(--whisper)', text: 'var(--stone)' },
  'in-progress': { bg: 'rgba(245,158,11,0.06)', border: '#f59e0b', text: '#f59e0b' },
};

export function MVPBuilder({ projectId, onStepStart }: MVPBuilderProps) {
  const [plan, setPlan] = useState<{ eligible: boolean; validationScore: number | null; steps: MVPStep[]; currentStep: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [startingStep, setStartingStep] = useState<string | null>(null);

  useEffect(() => {
    apiClient.get(`/api/validation/projects/${projectId}/mvp-plan`)
      .then(resp => setPlan(resp.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [projectId]);

  const handleStart = async (step: string) => {
    setStartingStep(step);
    try {
      const resp = await apiClient.post(`/api/validation/projects/${projectId}/mvp-plan/steps/${step}/start`);
      if (resp.data) {
        // Update step status locally to in-progress so UI reflects the click
        setPlan(prev => prev ? {
          ...prev,
          steps: prev.steps.map(s => s.step === step ? { ...s, status: 'in-progress' as const } : s),
        } : prev);
        onStepStart?.(step, resp.data.prompt, resp.data.displayContent);
      }
    } catch (e) {
      console.error('Failed to start step', e);
      setStartingStep(null);
    }
  };

  if (loading) return null;
  if (!plan || !plan.eligible) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
          MVP Builder
        </div>
        <div style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 500 }}>
          Score {plan.validationScore}/10 — eligible
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
        {plan.steps.map((step, idx) => {
          const style = STATUS_STYLES[step.status] || STATUS_STYLES.locked;
          const isStarting = startingStep === step.step;

          return (
            <div
              key={step.step}
              style={{
                padding: '12px', borderRadius: 10,
                border: `1.5px solid ${style.border}`,
                backgroundColor: style.bg,
                opacity: step.status === 'locked' ? 0.5 : 1,
                position: 'relative',
              }}
            >
              {/* Step number */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--stone)' }}>{STEP_ICONS[step.step] || <ClipboardList size={16} />}</span>
                <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--stone)' }}>Step {idx + 1}</span>
                {step.status === 'completed' && (
                  <span style={{ fontSize: 10, fontWeight: 600, color: '#22c55e', marginLeft: 'auto' }}>Done</span>
                )}
              </div>

              <div style={{ fontSize: 13, fontWeight: 600, color: step.status === 'locked' ? 'var(--stone)' : 'var(--ink)', marginBottom: 4 }}>
                {step.title}
              </div>
              <div style={{ fontSize: 11, color: 'var(--stone)', lineHeight: 1.4, marginBottom: 8 }}>
                {step.description}
              </div>

              {step.status === 'available' && (
                <button
                  onClick={() => handleStart(step.step)}
                  disabled={isStarting}
                  style={{
                    width: '100%', padding: '5px 0', borderRadius: 6,
                    border: 'none', backgroundColor: 'var(--accent)',
                    color: '#fff', fontSize: 11, fontWeight: 600,
                    cursor: isStarting ? 'wait' : 'pointer',
                    opacity: isStarting ? 0.7 : 1,
                  }}
                >
                  {isStarting ? 'Starting...' : 'Start'}
                </button>
              )}

              {step.status === 'in-progress' && (
                <div style={{ fontSize: 11, fontWeight: 600, color: '#f59e0b', textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', backgroundColor: '#f59e0b', animation: 'pulse 1.5s infinite' }} />
                  Generating...
                </div>
              )}

              {step.status === 'locked' && (
                <div style={{ fontSize: 10, color: 'var(--stone)', textAlign: 'center' }}>
                  Complete previous step
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
