'use client';

import React from 'react';
import { ResultCardShell } from './ResultCardShell';
import { DiagramGenerating } from './DiagramGenerating';
import type { ErdDiagramCardData } from '@/types/chat';

interface ErdCardProps {
  messageId: string;
  sessionId: string;
  data: ErdDiagramCardData & { agentName: string; agentRole: string };
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

function ErdCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: ErdCardProps) {
  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName}
      agentRole={data.agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="erd_diagram"
      status={status}
      editable={false}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      <ErdCardBody data={data} />
    </ResultCardShell>
  );
}

function ErdCardBody({ data }: { data: ErdDiagramCardData }) {
  return (
    <>
      {/* Title + table count badge */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>
          {data.title}
        </div>
        {data.tableCount != null && (
          <div
            style={{
              fontSize: 10,
              fontWeight: 600,
              color: '#6366f1',
              backgroundColor: 'rgba(99, 102, 241, 0.1)',
              borderRadius: 6,
              padding: '2px 8px',
            }}
          >
            {data.tableCount} tables
          </div>
        )}
      </div>

      {/* Description */}
      <p style={{ fontSize: 13, color: 'var(--stone)', lineHeight: 1.5, marginBottom: data.svg ? 12 : 0, marginTop: 0 }}>
        {data.description}
      </p>

      {/* SVG ERD diagram */}
      {data.svg && (
        <div
          style={{
            maxHeight: 400,
            overflowY: 'auto',
            overflowX: 'auto',
            borderRadius: 8,
            border: '1px solid var(--whisper)',
            backgroundColor: '#fafafa',
          }}
        >
          <div
            dangerouslySetInnerHTML={{ __html: data.svg }}
            style={{ padding: 8 }}
          />
        </div>
      )}

      {/* Loading state when SVG is being generated */}
      {!data.svg && (
        <DiagramGenerating label="Database schema diagram" />
      )}
    </>
  );
}

export const ErdCard = React.memo(ErdCardInner);
