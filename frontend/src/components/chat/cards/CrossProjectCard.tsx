'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ResultCardShell } from './ResultCardShell';

interface CrossProjectAction {
  label: string;
  actionType: 'navigate' | 'share_finding';
  targetProjectId: string;
}

interface CrossProjectCardData {
  referencedProjectId: string;
  referencedProjectName: string;
  overlap: string;
  sharedInsights?: string[];
  actions: CrossProjectAction[];
  agentName: string;
  agentRole: string;
}

interface CrossProjectCardProps {
  messageId: string;
  sessionId: string;
  data: CrossProjectCardData;
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

function CrossProjectCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: CrossProjectCardProps) {
  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName}
      agentRole={data.agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="cross_project_link"
      status={status}
      editable={false}
      exportable={false}
      onAgentMention={onAgentMention}
    >
      <CrossProjectCardBody data={data} />
    </ResultCardShell>
  );
}

function CrossProjectCardBody({ data }: { data: CrossProjectCardData }) {
  const router = useRouter();
  const actions = Array.isArray(data.actions) ? data.actions : [];
  const insights = Array.isArray(data.sharedInsights) ? data.sharedInsights : [];

  return (
    <>
      {/* Project reference chip */}
      <div style={{ marginBottom: 8 }}>
        <span
          style={{
            display: 'inline-block',
            padding: '3px 10px',
            borderRadius: 12,
            backgroundColor: 'rgba(97, 114, 243, 0.12)',
            color: 'var(--accent)',
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          #{data.referencedProjectName}
        </span>
      </div>

      {/* Overlap description */}
      <div
        style={{
          fontSize: 13,
          color: 'var(--ink)',
          lineHeight: 1.5,
          marginBottom: insights.length > 0 ? 10 : 12,
        }}
      >
        {data.overlap}
      </div>

      {/* Shared insights bullet list */}
      {insights.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          {insights.map((insight, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                marginBottom: 4,
              }}
            >
              <div
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: '50%',
                  backgroundColor: 'var(--stone)',
                  flexShrink: 0,
                  marginTop: 5,
                }}
              />
              <span
                style={{
                  fontSize: 12,
                  color: 'var(--ink)',
                  lineHeight: 1.4,
                }}
              >
                {insight}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Action buttons */}
      {actions.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {actions.map((action, idx) => {
            if (action.actionType === 'navigate') {
              return (
                <button
                  key={idx}
                  onClick={() => router.push(`/chat/${action.targetProjectId}`)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 8,
                    border: 'none',
                    backgroundColor: 'var(--accent)',
                    color: '#ffffff',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  {action.label}
                </button>
              );
            }

            if (action.actionType === 'share_finding') {
              return (
                <button
                  key={idx}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 8,
                    border: '1px solid var(--whisper)',
                    backgroundColor: 'transparent',
                    color: 'var(--accent)',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  {action.label}
                </button>
              );
            }

            return null;
          })}
        </div>
      )}
    </>
  );
}

export const CrossProjectCard = React.memo(CrossProjectCardInner);
