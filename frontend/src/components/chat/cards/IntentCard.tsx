'use client';

import React from 'react';
import { ResultCardShell } from './ResultCardShell';

interface IntentCardAction {
  label: string;
  actionType: 'connect_integration' | 'generate_copy' | 'dismiss';
  payload?: Record<string, unknown>;
}

interface IntentCardData {
  detectedIntent: string;
  integrationId: string;
  integrationName: string;
  integrationDescription: string;
  confidence: number;
  actions: IntentCardAction[];
  agentName: string;
  agentRole: string;
}

interface IntentCardProps {
  messageId: string;
  sessionId: string;
  data: IntentCardData;
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

function IntentCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: IntentCardProps) {
  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName}
      agentRole={data.agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="intent_integration"
      status={status}
      editable={false}
      exportable={false}
      onAgentMention={onAgentMention}
    >
      <IntentCardBody data={data} />
    </ResultCardShell>
  );
}

function IntentCardBody({ data }: { data: IntentCardData }) {
  const actions = Array.isArray(data.actions) ? data.actions : [];

  return (
    <>
      {/* Integration name */}
      <div
        style={{
          fontSize: 13,
          fontWeight: 600,
          color: 'var(--ink)',
          marginBottom: 4,
        }}
      >
        {data.integrationName}
      </div>

      {/* Detected intent */}
      <div
        style={{
          fontSize: 13,
          color: 'var(--ink)',
          lineHeight: 1.5,
          marginBottom: 4,
        }}
      >
        {data.detectedIntent}
      </div>

      {/* Integration description */}
      <div
        style={{
          fontSize: 12,
          color: 'var(--stone)',
          lineHeight: 1.4,
          marginBottom: 12,
        }}
      >
        {data.integrationDescription}
      </div>

      {/* Action buttons */}
      {actions.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {actions.map((action, idx) => {
            if (action.actionType === 'connect_integration') {
              return (
                <button
                  key={idx}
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

            if (action.actionType === 'generate_copy') {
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

            if (action.actionType === 'dismiss') {
              return (
                <button
                  key={idx}
                  style={{
                    padding: '6px 8px',
                    borderRadius: 8,
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: 'var(--stone)',
                    fontSize: 12,
                    fontWeight: 500,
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

export const IntentCard = React.memo(IntentCardInner);
