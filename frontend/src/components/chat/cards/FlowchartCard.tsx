'use client';

import React from 'react';
import { ResultCardShell } from './ResultCardShell';
import { DiagramGenerating } from './DiagramGenerating';
import type { FlowchartCardData } from '@/types/chat';

interface FlowchartCardProps {
  messageId: string;
  sessionId: string;
  data: FlowchartCardData & { agentName: string; agentRole: string };
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

function FlowchartCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: FlowchartCardProps) {
  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName}
      agentRole={data.agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="flowchart"
      status={status}
      editable={false}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      <FlowchartCardBody data={data} />
    </ResultCardShell>
  );
}

function FlowchartCardBody({ data }: { data: FlowchartCardData }) {
  return (
    <>
      {/* Title + node count badge */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>
          {data.title}
        </div>
        {data.nodeCount != null && (
          <div
            style={{
              fontSize: 10,
              fontWeight: 600,
              color: '#ea580c',
              backgroundColor: 'rgba(234, 88, 12, 0.1)',
              borderRadius: 6,
              padding: '2px 8px',
            }}
          >
            {data.nodeCount} nodes
          </div>
        )}
      </div>

      {/* Description */}
      <p style={{ fontSize: 13, color: 'var(--stone)', lineHeight: 1.5, marginBottom: data.svg ? 12 : 0, marginTop: 0 }}>
        {data.description}
      </p>

      {/* SVG flowchart */}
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
        <DiagramGenerating label="System architecture diagram" />
      )}
    </>
  );
}

export const FlowchartCard = React.memo(FlowchartCardInner);
