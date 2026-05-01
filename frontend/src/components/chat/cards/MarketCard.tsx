'use client';

import React, { useState } from 'react';
import { ResultCardShell, useCardEdit } from './ResultCardShell';

interface MarketMetric {
  label: string;
  value: string;
  subtext?: string;
}

interface MarketSegment {
  name: string;
  size?: string;
  description: string;
}

interface MarketCardData {
  summary: string;
  metrics: MarketMetric[];
  segments?: MarketSegment[];
  sources?: string[];
  agentName: string;
  agentRole: string;
}

interface MarketCardProps {
  messageId: string;
  sessionId: string;
  data: MarketCardData;
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

function MarketCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: MarketCardProps) {
  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName}
      agentRole={data.agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="market_data"
      status={status}
      editable={true}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      <MarketCardBody data={data} />
    </ResultCardShell>
  );
}

function MarketCardBody({ data }: { data: MarketCardData }) {
  const { isEditing, onFieldChange } = useCardEdit();
  const [localData, setLocalData] = useState(data);

  const updateField = (field: string, value: unknown) => {
    const updated = { ...localData, [field]: value };
    setLocalData(updated);
    onFieldChange({ [field]: value });
  };

  const updateMetric = (idx: number, field: string, value: string) => {
    const metrics = [...(Array.isArray(localData.metrics) ? localData.metrics : [])];
    metrics[idx] = { ...metrics[idx], [field]: value };
    setLocalData({ ...localData, metrics });
    onFieldChange({ metrics });
  };

  const updateSegment = (idx: number, field: string, value: string) => {
    const segments = [...(Array.isArray(localData.segments) ? localData.segments : [])];
    segments[idx] = { ...segments[idx], [field]: value };
    setLocalData({ ...localData, segments });
    onFieldChange({ segments });
  };

  // Truncate summary to first sentence for compact display
  const displaySummary = (() => {
    const s = localData.summary ?? '';
    const match = s.match(/^[^.!?]+[.!?]/);
    return match ? match[0] : s.slice(0, 100) + (s.length > 100 ? '...' : '');
  })();

  return (
    <>
      {isEditing ? (
        <textarea
          value={localData.summary}
          onChange={(e) => updateField('summary', e.target.value)}
          style={editTextareaStyle}
          rows={2}
        />
      ) : (
        <p style={{ fontSize: 13, color: 'var(--stone)', marginBottom: 14, lineHeight: 1.5 }}>
          {displaySummary}
        </p>
      )}

      {/* Metrics — filter out placeholders like "XXX million USD" */}
      {Array.isArray(localData.metrics) && localData.metrics.filter(m => !/X{2,}/i.test(m.value ?? '')).length > 0 && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
          {localData.metrics.filter(m => !/X{2,}/i.test(m.value ?? '')).map((metric, idx) => (
            <div
              key={idx}
              style={{
                border: '1px solid var(--whisper)',
                borderRadius: 10,
                padding: '10px 16px',
                minWidth: 100,
                flex: '1 1 auto',
              }}
            >
              {isEditing ? (
                <input
                  value={metric.value}
                  onChange={(e) => updateMetric(idx, 'value', e.target.value)}
                  style={{ ...editInputStyle, fontSize: 18, fontWeight: 700 }}
                />
              ) : (
                <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--ink)', lineHeight: 1.1, marginBottom: 4 }}>
                  {metric.value}
                </div>
              )}
              {isEditing ? (
                <input
                  value={metric.label}
                  onChange={(e) => updateMetric(idx, 'label', e.target.value)}
                  style={{ ...editInputStyle, fontSize: 10, fontWeight: 600 }}
                />
              ) : (
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--stone)' }}>
                  {metric.label}
                </div>
              )}
              {metric.subtext && !isEditing && (
                <div style={{ fontSize: 10, color: 'var(--stone)', marginTop: 2, opacity: 0.75 }}>
                  {metric.subtext}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Segments */}
      {Array.isArray(localData.segments) && localData.segments.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--stone)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Market segments
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {localData.segments.map((segment, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  padding: '6px 10px',
                  backgroundColor: 'var(--whisper)',
                  borderRadius: 8,
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {isEditing ? (
                      <input
                        value={segment.name}
                        onChange={(e) => updateSegment(idx, 'name', e.target.value)}
                        style={{ ...editInputStyle, fontSize: 12, fontWeight: 600 }}
                      />
                    ) : (
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}>{segment.name}</span>
                    )}
                    {segment.size && !/X{2,}/i.test(segment.size) && (
                      <span style={{ fontSize: 10, color: 'var(--accent)', fontWeight: 500, backgroundColor: 'rgba(97, 114, 243, 0.12)', padding: '1px 6px', borderRadius: 4 }}>
                        {segment.size}
                      </span>
                    )}
                  </div>
                  {isEditing ? (
                    <input
                      value={segment.description}
                      onChange={(e) => updateSegment(idx, 'description', e.target.value)}
                      style={{ ...editInputStyle, fontSize: 11, marginTop: 2 }}
                    />
                  ) : (
                    <div style={{ fontSize: 12, color: 'var(--stone)', marginTop: 2, lineHeight: 1.4 }}>
                      {segment.description}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {Array.isArray(localData.sources) && localData.sources.length > 0 && (
        <div style={{ borderTop: '1px solid var(--whisper)', paddingTop: 8 }}>
          <div style={{ fontSize: 11, color: 'var(--stone)', opacity: 0.7 }}>
            Sources: {localData.sources.join(' · ')}
          </div>
        </div>
      )}
    </>
  );
}

const editInputStyle: React.CSSProperties = {
  width: '100%',
  border: '1px solid var(--whisper)',
  borderRadius: 4,
  padding: '2px 6px',
  color: 'var(--ink)',
  backgroundColor: 'rgba(97, 114, 243, 0.04)',
  outline: 'none',
  fontFamily: 'inherit',
};

const editTextareaStyle: React.CSSProperties = {
  width: '100%',
  border: '1px solid var(--whisper)',
  borderRadius: 6,
  padding: '6px 10px',
  fontSize: 13,
  color: 'var(--stone)',
  backgroundColor: 'rgba(97, 114, 243, 0.04)',
  outline: 'none',
  resize: 'vertical',
  fontFamily: 'inherit',
  lineHeight: 1.5,
  marginBottom: 14,
};

export const MarketCard = React.memo(MarketCardInner);
