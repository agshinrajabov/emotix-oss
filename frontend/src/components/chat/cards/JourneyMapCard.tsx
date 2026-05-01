'use client';

import React from 'react';
import { ResultCardShell } from './ResultCardShell';
import type { JourneyMapCardData } from '@/types/chat';

interface JourneyMapCardProps {
  messageId: string;
  sessionId: string;
  data: JourneyMapCardData & { agentName: string; agentRole: string };
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

function JourneyMapCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: JourneyMapCardProps) {
  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName}
      agentRole={data.agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="journey_map"
      status={status}
      editable={false}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      <JourneyMapCardBody data={data} />
    </ResultCardShell>
  );
}

function emotionStringToScore(emotion: string): number {
  const lower = emotion.toLowerCase();
  if (lower.includes('frustrat') || lower.includes('angry') || lower.includes('negative')) return -2;
  if (lower.includes('dissatisf') || lower.includes('annoyed') || lower.includes('confused')) return -1;
  if (lower.includes('neutral') || lower.includes('uncertain') || lower.includes('indifferent')) return 0;
  if (lower.includes('satisf') || lower.includes('happy') || lower.includes('pleased')) return 1;
  if (lower.includes('delight') || lower.includes('excited') || lower.includes('positive')) return 2;
  return 0;
}

function resolveEmotionScore(stage: any): number {
  if (typeof stage.emotionScore === 'number') return stage.emotionScore;
  if (typeof stage.emotion === 'string') return emotionStringToScore(stage.emotion);
  return 0;
}

function getEmotionColor(score: number): string {
  if (score <= -2) return '#ef4444';
  if (score === -1) return '#f97316';
  if (score === 0) return '#9ca3af';
  if (score === 1) return '#3b82f6';
  return '#22c55e';
}

function JourneyMapCardBody({ data }: { data: JourneyMapCardData }) {
  const stages = Array.isArray(data.stages) ? data.stages : [];

  // Empty state for empty stages
  if (stages.length === 0) {
    return (
      <>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', marginBottom: 6 }}>
          {data.title}
        </div>
        <div
          style={{
            padding: '20px 16px',
            textAlign: 'center',
            color: 'var(--stone)',
            fontSize: 12,
            fontStyle: 'italic',
            backgroundColor: 'rgba(0,0,0,0.02)',
            borderRadius: 8,
            border: '1px dashed var(--whisper)',
          }}
        >
          No journey map data available.
        </div>
      </>
    );
  }

  return (
    <>
      {/* Title */}
      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', marginBottom: 6 }}>
        {data.title}
      </div>

      {/* Persona */}
      {data.persona && (
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            backgroundColor: 'rgba(124, 58, 237, 0.08)',
            borderRadius: 6,
            padding: '4px 10px',
            marginBottom: 10,
          }}
        >
          <div
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              backgroundColor: '#7c3aed',
              flexShrink: 0,
            }}
          />
          <span style={{ fontSize: 12, fontWeight: 600, color: '#7c3aed' }}>
            {data.persona.name}
          </span>
          <span style={{ fontSize: 11, color: 'var(--stone)' }}>
            {data.persona.occupation}
          </span>
        </div>
      )}

      {/* Vertical compact stage cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {stages.map((stage, idx) => {
          const emotionScore = resolveEmotionScore(stage);
          const emotionColor = getEmotionColor(emotionScore);
          const touchpoints = Array.isArray(stage.touchpoints) ? stage.touchpoints : [];
          const painPoints = Array.isArray(stage.painPoints) ? stage.painPoints : [];
          const opportunities = Array.isArray(stage.opportunities) ? stage.opportunities : [];

          return (
            <div
              key={idx}
              style={{
                borderTop: '1px solid var(--whisper)',
                borderRight: '1px solid var(--whisper)',
                borderBottom: '1px solid var(--whisper)',
                borderLeft: `3px solid ${emotionColor}`,
                borderRadius: '0 6px 6px 0',
                padding: 8,
                backgroundColor: 'var(--paper)',
              }}
            >
              {/* Header row: emotion dot + stage name + duration pill */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  marginBottom: touchpoints.length > 0 || painPoints.length > 0 || opportunities.length > 0 ? 6 : 0,
                }}
              >
                <div
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    backgroundColor: emotionColor,
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', lineHeight: 1.2 }}>
                  {stage.name}
                </span>
                {stage.duration && (
                  <span
                    style={{
                      fontSize: 10,
                      color: 'var(--stone)',
                      backgroundColor: 'rgba(0,0,0,0.05)',
                      borderRadius: 4,
                      padding: '1px 6px',
                      marginLeft: 'auto',
                      flexShrink: 0,
                      lineHeight: 1.4,
                    }}
                  >
                    {stage.duration}
                  </span>
                )}
              </div>

              {/* Labeled bullet lists */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {/* Touchpoints */}
                {touchpoints.length > 0 && (
                  <div>
                    <span style={{ fontSize: 11, color: 'var(--stone)', fontWeight: 500 }}>Touchpoints: </span>
                    {touchpoints.map((tp, tpIdx) => (
                      <span key={tpIdx} style={{ fontSize: 12, color: 'var(--ink)', lineHeight: 1.4 }}>
                        <span style={{ color: 'var(--stone)', margin: '0 3px' }}>{tpIdx > 0 ? '\u00b7' : '\u2022'}</span>
                        {tp}
                      </span>
                    ))}
                  </div>
                )}

                {/* Pain Points */}
                {painPoints.length > 0 && (
                  <div>
                    <span style={{ fontSize: 11, color: '#EF4444', fontWeight: 500 }}>Pain Points: </span>
                    {painPoints.map((pp, ppIdx) => (
                      <span key={ppIdx} style={{ fontSize: 12, color: 'var(--ink)', lineHeight: 1.4 }}>
                        <span style={{ color: '#EF4444', margin: '0 3px' }}>{ppIdx > 0 ? '\u00b7' : '\u2022'}</span>
                        {pp}
                      </span>
                    ))}
                  </div>
                )}

                {/* Opportunities */}
                {opportunities.length > 0 && (
                  <div>
                    <span style={{ fontSize: 11, color: '#10B981', fontWeight: 500 }}>Opportunities: </span>
                    {opportunities.map((opp, oppIdx) => (
                      <span key={oppIdx} style={{ fontSize: 12, color: 'var(--ink)', lineHeight: 1.4 }}>
                        <span style={{ color: '#10B981', margin: '0 3px' }}>{oppIdx > 0 ? '\u00b7' : '\u2022'}</span>
                        {opp}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Critical moments */}
      {Array.isArray(data.criticalMoments) && data.criticalMoments.length > 0 && (
        <div
          style={{
            marginTop: 12,
            padding: '10px 14px',
            backgroundColor: 'rgba(239, 68, 68, 0.06)',
            borderRadius: 8,
            border: '1px solid rgba(239, 68, 68, 0.2)',
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 600, color: '#ef4444', marginBottom: 4 }}>
            Critical Moments
          </div>
          {data.criticalMoments.map((cm, cmIdx) => (
            <div
              key={cmIdx}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 5,
                marginBottom: 3,
              }}
            >
              <div style={{ width: 5, height: 5, borderRadius: '50%', backgroundColor: '#ef4444', flexShrink: 0, marginTop: 4 }} />
              <span style={{ fontSize: 12, color: 'var(--ink)', lineHeight: 1.4 }}>{cm}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export const JourneyMapCard = React.memo(JourneyMapCardInner);
