'use client';

import React, { useState } from 'react';
import { ResultCardShell, useCardEdit } from './ResultCardShell';

interface Competitor {
  name: string;
  description?: string;
  tagline: string;
  pricing?: string;
  strengths: string[];
  weaknesses: string[];
  marketPosition?: string;
  url?: string;
}

interface CompetitorCardData {
  summary: string;
  competitors: Competitor[];
  totalFound: number;
  marketGap?: string;
  agentName: string;
  agentRole: string;
}

interface CompetitorCardProps {
  messageId: string;
  sessionId: string;
  data: CompetitorCardData;
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

function CompetitorCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: CompetitorCardProps) {
  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName}
      agentRole={data.agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="competitor_landscape"
      status={status}
      editable={true}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      <CompetitorCardBody data={data} />
    </ResultCardShell>
  );
}

function CompetitorCardBody({ data }: { data: CompetitorCardData }) {
  const { isEditing, onFieldChange } = useCardEdit();
  const [localData, setLocalData] = useState(data);

  const competitors = Array.isArray(localData.competitors) ? localData.competitors : [];
  const visibleCompetitors = competitors.slice(0, 5);
  const overflowCount = (localData.totalFound ?? competitors.length) - visibleCompetitors.length;

  const updateField = (field: string, value: unknown) => {
    const updated = { ...localData, [field]: value };
    setLocalData(updated);
    onFieldChange({ [field]: value });
  };

  const updateCompetitor = (idx: number, field: string, value: unknown) => {
    const updated = [...competitors];
    updated[idx] = { ...updated[idx], [field]: value };
    setLocalData({ ...localData, competitors: updated });
    onFieldChange({ competitors: updated });
  };

  const updateCompetitorListItem = (
    compIdx: number,
    listField: 'strengths' | 'weaknesses',
    itemIdx: number,
    value: string
  ) => {
    const updated = [...competitors];
    const list = [...(Array.isArray(updated[compIdx][listField]) ? updated[compIdx][listField] : [])];
    list[itemIdx] = value;
    updated[compIdx] = { ...updated[compIdx], [listField]: list };
    setLocalData({ ...localData, competitors: updated });
    onFieldChange({ competitors: updated });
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
          style={editableTextareaStyle}
          rows={2}
        />
      ) : (
        <p style={{
          fontSize: 13,
          color: 'var(--stone)',
          marginBottom: 10,
          lineHeight: 1.5,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}>
          {displaySummary}
        </p>
      )}

      {/* Competitor grid */}
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
        {visibleCompetitors.map((competitor, cIdx) => (
          <div
            key={cIdx}
            style={{
              minWidth: 205,
              maxWidth: 215,
              border: '1px solid var(--whisper)',
              borderRadius: 10,
              padding: '10px 12px',
              flexShrink: 0,
              backgroundColor: 'var(--paper)',
            }}
          >
            <div style={{ marginBottom: 6 }}>
              {isEditing ? (
                <input
                  value={competitor.name}
                  onChange={(e) => updateCompetitor(cIdx, 'name', e.target.value)}
                  style={editableInputStyle}
                />
              ) : (
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  {competitor.url ? (
                    <a href={competitor.url} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'none' }}>
                      {competitor.name}
                    </a>
                  ) : (
                    <span>{competitor.name}</span>
                  )}
                  {!isEditing && (() => {
                    const hasDesc = !!competitor.description;
                    const hasPricing = !!competitor.pricing && competitor.pricing !== 'Unknown';
                    const hasStrengths = Array.isArray(competitor.strengths) && competitor.strengths.length >= 2;
                    const hasWeaknesses = Array.isArray(competitor.weaknesses) && competitor.weaknesses.length >= 2;
                    const score = [hasDesc, hasPricing, hasStrengths, hasWeaknesses].filter(Boolean).length;
                    const dotColor = score >= 4 ? '#22c55e' : score >= 2 ? '#f59e0b' : '#ef4444';
                    return (
                      <div
                        style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: dotColor, flexShrink: 0 }}
                        title={`Data completeness: ${score}/4`}
                      />
                    );
                  })()}
                </div>
              )}
              {isEditing ? (
                <input
                  value={competitor.tagline}
                  onChange={(e) => updateCompetitor(cIdx, 'tagline', e.target.value)}
                  style={{ ...editableInputStyle, fontSize: 11, color: 'var(--stone)', marginTop: 2 }}
                />
              ) : (
                competitor.tagline && (
                  <div style={{ fontSize: 12, color: 'var(--stone)', marginTop: 2, lineHeight: 1.5 }}>
                    {competitor.tagline}
                  </div>
                )
              )}
            </div>

            {/* Description — single line */}
            {competitor.description && !isEditing && (
              <div style={{
                fontSize: 12,
                color: 'var(--stone)',
                marginBottom: 6,
                lineHeight: 1.5,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}>
                {competitor.description}
              </div>
            )}

            {competitor.pricing && !isEditing && (
              <div style={{
                fontSize: 12,
                color: 'var(--ink)',
                backgroundColor: 'var(--whisper)',
                borderRadius: 8,
                padding: '3px 10px',
                display: 'inline-block',
                marginBottom: 6,
                fontWeight: 500,
                lineHeight: 1.5,
              }}>
                {competitor.pricing}
              </div>
            )}
            {isEditing && (
              <input
                value={competitor.pricing ?? ''}
                onChange={(e) => updateCompetitor(cIdx, 'pricing', e.target.value)}
                placeholder="Pricing"
                style={{ ...editableInputStyle, fontSize: 11, marginBottom: 8 }}
              />
            )}

            {(() => {
              const strengths = Array.isArray(competitor.strengths) ? competitor.strengths : [];
              return strengths.length > 0 ? (
                strengths.slice(0, 1).map((s, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 5, marginBottom: 3 }}>
                    <div style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: 'var(--success)', flexShrink: 0, marginTop: 4 }} />
                    {isEditing ? (
                      <input
                        value={s}
                        onChange={(e) => updateCompetitorListItem(cIdx, 'strengths', i, e.target.value)}
                        style={{ ...editableInputStyle, fontSize: 11, flex: 1 }}
                      />
                    ) : (
                      <span style={{ fontSize: 12, color: 'var(--ink)', lineHeight: 1.5 }}>{s}</span>
                    )}
                  </div>
                ))
              ) : !isEditing ? (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 5, marginBottom: 3 }}>
                  <div style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: 'var(--success)', flexShrink: 0, marginTop: 4, opacity: 0.4 }} />
                  <span style={{ fontSize: 12, color: 'var(--stone)', lineHeight: 1.5, fontStyle: 'italic' }}>Not available</span>
                </div>
              ) : null;
            })()}

            {(() => {
              const weaknesses = Array.isArray(competitor.weaknesses) ? competitor.weaknesses : [];
              return weaknesses.length > 0 ? (
                weaknesses.slice(0, 1).map((w, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 5, marginBottom: 3 }}>
                    <div style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: 'var(--error)', flexShrink: 0, marginTop: 4 }} />
                    {isEditing ? (
                      <input
                        value={w}
                        onChange={(e) => updateCompetitorListItem(cIdx, 'weaknesses', i, e.target.value)}
                        style={{ ...editableInputStyle, fontSize: 11, flex: 1 }}
                      />
                    ) : (
                      <span style={{ fontSize: 12, color: 'var(--ink)', lineHeight: 1.5 }}>{w}</span>
                    )}
                  </div>
                ))
              ) : !isEditing ? (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 5, marginBottom: 3 }}>
                  <div style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: 'var(--error)', flexShrink: 0, marginTop: 4, opacity: 0.4 }} />
                  <span style={{ fontSize: 12, color: 'var(--stone)', lineHeight: 1.5, fontStyle: 'italic' }}>Not available</span>
                </div>
              ) : null;
            })()}

            {competitor.marketPosition && !isEditing && (() => {
              const pos = competitor.marketPosition!.toLowerCase();
              let bgColor = 'rgba(156, 163, 175, 0.15)';
              let textColor = 'var(--stone)';
              if (pos.includes('leader')) {
                bgColor = 'rgba(59, 130, 246, 0.12)';
                textColor = '#2563eb';
              } else if (pos.includes('challenger')) {
                bgColor = 'rgba(139, 92, 246, 0.12)';
                textColor = '#7c3aed';
              }
              return (
                <div style={{
                  fontSize: 11,
                  color: textColor,
                  backgroundColor: bgColor,
                  borderRadius: 9999,
                  padding: '2px 8px',
                  display: 'inline-block',
                  marginTop: 6,
                  fontWeight: 600,
                  lineHeight: 1.5,
                }}>
                  {competitor.marketPosition}
                </div>
              );
            })()}
          </div>
        ))}

        {overflowCount > 0 && (
          <div style={{ minWidth: 80, border: '1px dashed var(--whisper)', borderRadius: 10, padding: '12px 14px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--stone)', fontSize: 12, fontWeight: 500 }}>
            +{overflowCount} more
          </div>
        )}
      </div>

      {localData.marketGap && (
        <div style={{ marginTop: 12, padding: '10px 14px', backgroundColor: 'rgba(97, 114, 243, 0.06)', borderRadius: 8, border: '1px solid rgba(97, 114, 243, 0.2)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', marginBottom: 3 }}>Market gap</div>
          {isEditing ? (
            <textarea
              value={localData.marketGap}
              onChange={(e) => updateField('marketGap', e.target.value)}
              style={{ ...editableTextareaStyle, fontSize: 12 }}
              rows={2}
            />
          ) : (
            <div style={{ fontSize: 12, color: 'var(--ink)', lineHeight: 1.5 }}>
              {(() => {
                const g = localData.marketGap ?? '';
                const m = g.match(/^[^.!?]+[.!?]/);
                return m ? m[0] : g.slice(0, 120) + (g.length > 120 ? '...' : '');
              })()}
            </div>
          )}
        </div>
      )}
    </>
  );
}

const editableInputStyle: React.CSSProperties = {
  width: '100%',
  border: '1px solid var(--whisper)',
  borderRadius: 4,
  padding: '2px 6px',
  fontSize: 13,
  fontWeight: 600,
  color: 'var(--ink)',
  backgroundColor: 'rgba(97, 114, 243, 0.04)',
  outline: 'none',
  fontFamily: 'inherit',
};

const editableTextareaStyle: React.CSSProperties = {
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
  marginBottom: 12,
};

export const CompetitorCard = React.memo(CompetitorCardInner);
