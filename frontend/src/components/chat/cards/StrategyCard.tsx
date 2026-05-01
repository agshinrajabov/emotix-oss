'use client';

import React, { useState } from 'react';
import { ResultCardShell, useCardEdit } from './ResultCardShell';

interface StrategyPoint {
  priority: 'high' | 'medium' | 'low';
  label: string;
  insight: string;
}

interface StrategyCardData {
  summary: string;
  points: StrategyPoint[];
  agentName: string;
  agentRole: string;
}

interface StrategyCardProps {
  messageId: string;
  sessionId: string;
  data: StrategyCardData;
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

const PRIORITY_COLORS: Record<StrategyPoint['priority'], string> = {
  high: '#EF4444',
  medium: '#F59E0B',
  low: '#10B981',
};

const PRIORITY_ORDER: Record<StrategyPoint['priority'], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const STRATEGY_PERSPECTIVE_MAP: Record<string, string> = {
  product_manager: 'Competitive Strategy',
  product_owner: 'Competitive Strategy',
  product_strategist: 'Market Strategy',
  content_strategist: 'Content & GTM Strategy',
  content_writer: 'Content & GTM Strategy',
  marketing_specialist: 'Marketing Strategy',
  data_analyst: 'Data-Driven Insights',
  business_analyst: 'Business Strategy',
};

function StrategyCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: StrategyCardProps) {
  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName}
      agentRole={data.agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="strategy_insight"
      status={status}
      editable={true}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      <StrategyCardBody data={data} />
    </ResultCardShell>
  );
}

function StrategyCardBody({ data }: { data: StrategyCardData }) {
  const { isEditing, onFieldChange } = useCardEdit();
  const [localData, setLocalData] = useState(data);

  const updateField = (field: string, value: unknown) => {
    const updated = { ...localData, [field]: value };
    setLocalData(updated);
    onFieldChange({ [field]: value });
  };

  const updatePoint = (idx: number, field: string, value: string) => {
    const points = [...(Array.isArray(localData.points) ? localData.points : [])];
    points[idx] = { ...points[idx], [field]: value };
    setLocalData({ ...localData, points });
    onFieldChange({ points });
  };

  // Normalize points: handle cases where cardData has non-standard structure
  // (e.g., business_model_canvas data tagged as strategy_insight)
  const rawPoints = Array.isArray(localData.points) ? localData.points : [];
  const points: StrategyPoint[] = rawPoints.map((p: any) => ({
    priority: (['high', 'medium', 'low'].includes(p.priority) ? p.priority : 'medium') as StrategyPoint['priority'],
    label: typeof p.label === 'string' ? p.label : String(p.label ?? ''),
    insight: typeof p.insight === 'string' ? p.insight
      : typeof p.insight === 'object' && p.insight !== null
        ? (Array.isArray(p.insight) ? p.insight.join(', ') : JSON.stringify(p.insight))
        : String(p.insight ?? ''),
  }));
  const sortedPoints = [...points].sort(
    (a, b) => (PRIORITY_ORDER[a.priority] ?? 2) - (PRIORITY_ORDER[b.priority] ?? 2)
  );

  return (
    <>
      {/* Perspective subtitle */}
      {data.agentRole && STRATEGY_PERSPECTIVE_MAP[data.agentRole] && (
        <div style={{ fontSize: 11, color: 'var(--stone)', fontWeight: 500, letterSpacing: '0.03em', textTransform: 'uppercase' as const, marginBottom: 8 }}>
          {STRATEGY_PERSPECTIVE_MAP[data.agentRole]}
        </div>
      )}

      {isEditing ? (
        <textarea
          value={localData.summary}
          onChange={(e) => updateField('summary', e.target.value)}
          style={editTextareaStyle}
          rows={2}
        />
      ) : localData.summary && localData.summary.length >= 20 ? (
        <div style={{
          fontSize: 12,
          color: 'var(--stone)',
          marginBottom: 10,
          lineHeight: 1.5,
          overflow: 'hidden',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical' as const,
        }}>
          {localData.summary}
        </div>
      ) : null}

      {/* Strategy points */}
      {sortedPoints.length === 0 && !isEditing && (
        <div style={{ fontSize: 12, color: 'var(--stone)', fontStyle: 'italic', padding: '8px 12px', backgroundColor: 'var(--whisper)', borderRadius: 8 }}>
          No strategic insights generated
        </div>
      )}
      {sortedPoints.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {sortedPoints.map((point, idx) => {
            const originalIdx = points.indexOf(point);
            const insightWords = (point.insight || '').split(/\s+/).filter(Boolean).length;
            const isShort = insightWords <= 8;
            return (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  padding: '4px 0',
                  borderBottom: idx < sortedPoints.length - 1 ? '1px solid rgba(0,0,0,0.04)' : 'none',
                }}
              >
                <div
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    backgroundColor: PRIORITY_COLORS[point.priority] ?? 'var(--stone)',
                    flexShrink: 0,
                    marginTop: 5,
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  {isEditing ? (
                    <>
                      <input
                        value={point.label}
                        onChange={(e) => updatePoint(originalIdx, 'label', e.target.value)}
                        style={{ ...editInputStyle, fontSize: 13, fontWeight: 600 }}
                      />
                      <input
                        value={point.insight}
                        onChange={(e) => updatePoint(originalIdx, 'insight', e.target.value)}
                        style={{ ...editInputStyle, fontSize: 13, marginTop: 2 }}
                      />
                    </>
                  ) : isShort ? (
                    /* Short insight: label and insight on same line */
                    <div style={{ fontSize: 13, lineHeight: 1.5 }}>
                      <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{point.label}</span>
                      {point.insight && (
                        <span style={{ color: '#636466', marginLeft: 6 }}> {point.insight}</span>
                      )}
                    </div>
                  ) : (
                    /* Longer insight: label on first line, insight below */
                    <>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', lineHeight: 1.5 }}>
                        {point.label}
                      </div>
                      {point.insight && (
                        <div style={{
                          fontSize: 13,
                          color: '#636466',
                          marginTop: 1,
                          lineHeight: 1.5,
                          overflow: 'hidden',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical' as const,
                        }}>
                          {point.insight}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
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

export const StrategyCard = React.memo(StrategyCardInner);
