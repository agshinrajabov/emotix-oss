'use client';

import React from 'react';
import { ResultCardShell } from './ResultCardShell';

interface BusinessModelCanvasCardProps {
  messageId: string;
  sessionId: string;
  data: Record<string, any>;
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

// The 9 building blocks of a Business Model Canvas in display order
const BMC_BLOCKS = [
  { key: 'keyPartners', label: 'Key Partners' },
  { key: 'keyActivities', label: 'Key Activities' },
  { key: 'valuePropositions', label: 'Value Propositions' },
  { key: 'customerRelationships', label: 'Customer Relationships' },
  { key: 'customerSegments', label: 'Customer Segments' },
  { key: 'keyResources', label: 'Key Resources' },
  { key: 'channels', label: 'Channels' },
  { key: 'costStructure', label: 'Cost Structure' },
  { key: 'revenueStreams', label: 'Revenue Streams' },
];

function extractText(value: unknown): string[] {
  if (!value) return [];
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.map(v => typeof v === 'string' ? v : typeof v === 'object' && v !== null ? (v.description || v.name || v.text || JSON.stringify(v)) : String(v));
  if (typeof value === 'object' && value !== null) {
    const obj = value as Record<string, any>;
    if (obj.items && Array.isArray(obj.items)) return extractText(obj.items);
    if (obj.description) return [obj.description];
    return Object.values(obj).flatMap(v => extractText(v)).slice(0, 5);
  }
  return [String(value)];
}

function BusinessModelCanvasCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: BusinessModelCanvasCardProps) {
  const agentName = data.agentName || 'Agent';
  const agentRole = data.agentRole || 'advisor';

  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={agentName}
      agentRole={agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="business_model_canvas"
      status={status}
      editable={false}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      {data.title && (
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', marginBottom: 10 }}>
          {data.title}
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {BMC_BLOCKS.map(({ key, label }) => {
          const items = extractText(data[key]);
          if (items.length === 0) return null;
          return (
            <div
              key={key}
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                backgroundColor: 'rgba(217, 119, 6, 0.04)',
                border: '1px solid rgba(217, 119, 6, 0.1)',
              }}
            >
              <div style={{ fontSize: 10, fontWeight: 600, color: '#d97706', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                {label}
              </div>
              <ul style={{ margin: 0, paddingLeft: 14, listStyle: 'disc' }}>
                {items.slice(0, 4).map((item, i) => (
                  <li key={i} style={{ fontSize: 12, color: 'var(--ink)', lineHeight: 1.5, marginBottom: 2 }}>
                    {item}
                  </li>
                ))}
                {items.length > 4 && (
                  <li style={{ fontSize: 11, color: 'var(--stone)', fontStyle: 'italic' }}>
                    +{items.length - 4} more
                  </li>
                )}
              </ul>
            </div>
          );
        })}
      </div>
    </ResultCardShell>
  );
}

export const BusinessModelCanvasCard = React.memo(BusinessModelCanvasCardInner);
