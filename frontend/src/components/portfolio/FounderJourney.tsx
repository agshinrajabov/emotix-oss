'use client';

import React, { useState, useEffect } from 'react';
import { apiClient } from '@/lib/api/client';
import { CheckCircle2, Search, Palette, Hammer, Rocket, BarChart3, type LucideIcon } from 'lucide-react';

interface JourneyStage {
  stage: string;
  completed: boolean;
  completedAt: string | null;
}

interface FounderJourneyProps {
  projectId: string;
}

const STAGE_CONFIG: Record<string, { label: string; Icon: LucideIcon }> = {
  validate: { label: 'Validate', Icon: CheckCircle2 },
  research: { label: 'Research', Icon: Search },
  design: { label: 'Design', Icon: Palette },
  build: { label: 'Build', Icon: Hammer },
  launch: { label: 'Launch', Icon: Rocket },
  measure: { label: 'Measure', Icon: BarChart3 },
};

export function FounderJourney({ projectId }: FounderJourneyProps) {
  const [stages, setStages] = useState<JourneyStage[]>([]);
  const [currentStage, setCurrentStage] = useState<string>('validate');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient.get(`/api/validation/projects/${projectId}/journey`)
      .then(resp => {
        const data = resp.data;
        setStages(data?.stages || []);
        setCurrentStage(data?.currentStage || 'validate');
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [projectId]);

  if (loading || stages.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
        Founder Journey
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
        {stages.map((stage, idx) => {
          const config = STAGE_CONFIG[stage.stage] || { label: stage.stage, Icon: CheckCircle2 };
          const isCurrent = stage.stage === currentStage;
          const isCompleted = stage.completed;

          return (
            <React.Fragment key={stage.stage}>
              {/* Stage node */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 50 }}>
                <div
                  style={{
                    width: 28, height: 28, borderRadius: '50%',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: isCompleted ? 12 : 14,
                    fontWeight: 600,
                    backgroundColor: isCompleted ? '#22c55e' : isCurrent ? 'var(--accent)' : 'var(--whisper)',
                    color: isCompleted || isCurrent ? '#fff' : 'var(--stone)',
                    border: isCurrent ? '2px solid var(--accent)' : 'none',
                    transition: 'all 0.3s',
                  }}
                >
                  {isCompleted ? <CheckCircle2 size={14} /> : <config.Icon size={14} />}
                </div>
                <span style={{
                  fontSize: 10, fontWeight: isCurrent ? 600 : 400,
                  color: isCompleted ? '#22c55e' : isCurrent ? 'var(--accent)' : 'var(--stone)',
                }}>
                  {config.label}
                </span>
              </div>
              {/* Connector line */}
              {idx < stages.length - 1 && (
                <div style={{
                  flex: 1, height: 2, minWidth: 12,
                  backgroundColor: isCompleted ? '#22c55e' : 'var(--whisper)',
                  marginTop: -16,
                  transition: 'background-color 0.3s',
                }} />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
