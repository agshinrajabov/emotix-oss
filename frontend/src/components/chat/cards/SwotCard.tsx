'use client';

import React from 'react';
import { ResultCardShell } from './ResultCardShell';
import type { SwotAnalysisCardData } from '@/types/chat';

interface SwotCardProps {
  messageId: string;
  sessionId: string;
  data: SwotAnalysisCardData & { agentName: string; agentRole: string };
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

function SwotCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: SwotCardProps) {
  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName}
      agentRole={data.agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="swot_analysis"
      status={status}
      editable={false}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      <SwotCardBody data={data} />
    </ResultCardShell>
  );
}

const quadrantColors = {
  strengths: '#22c55e',
  weaknesses: '#ef4444',
  opportunities: '#3b82f6',
  threats: '#f59e0b',
} as const;

const quadrantLabels = {
  strengths: 'Strengths',
  weaknesses: 'Weaknesses',
  opportunities: 'Opportunities',
  threats: 'Threats',
} as const;

function SwotCardBody({ data }: { data: SwotAnalysisCardData }) {
  return (
    <>
      {/* Title */}
      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', marginBottom: 12 }}>
        {data.title}
      </div>

      {/* SVG visualization if provided */}
      {data.svg && (
        <div
          dangerouslySetInnerHTML={{ __html: data.svg }}
          style={{
            marginBottom: 16,
            borderRadius: 8,
            overflow: 'hidden',
            border: '1px solid var(--whisper)',
          }}
        />
      )}

      {/* 2x2 SWOT Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 8,
        }}
      >
        {(Object.keys(quadrantColors) as Array<keyof typeof quadrantColors>).map((key) => {
          const color = quadrantColors[key];
          const label = quadrantLabels[key];
          const items = Array.isArray(data[key]) ? data[key] : [];

          return (
            <div
              key={key}
              style={{
                borderRadius: 10,
                border: `1px solid ${color}20`,
                backgroundColor: `${color}08`,
                padding: '12px 14px',
              }}
            >
              {/* Quadrant title */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  marginBottom: 8,
                }}
              >
                <div
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    backgroundColor: color,
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: color,
                    textTransform: 'uppercase',
                    letterSpacing: '0.03em',
                  }}
                >
                  {label}
                </span>
              </div>

              {/* Bullet list */}
              {items.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 6,
                    marginBottom: 4,
                  }}
                >
                  <div
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: '50%',
                      backgroundColor: color,
                      flexShrink: 0,
                      marginTop: 5,
                      opacity: 0.7,
                    }}
                  />
                  <span style={{ fontSize: 12, color: 'var(--ink)', lineHeight: 1.4 }}>
                    {item}
                  </span>
                </div>
              ))}

              {items.length === 0 && (
                <span style={{ fontSize: 11, color: 'var(--stone)', fontStyle: 'italic' }}>
                  No items
                </span>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

export const SwotCard = React.memo(SwotCardInner);
