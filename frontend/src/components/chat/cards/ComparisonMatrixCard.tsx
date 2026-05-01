'use client';

import React from 'react';
import { ResultCardShell } from './ResultCardShell';
import type { ComparisonMatrixCardData } from '@/types/chat';

interface ComparisonMatrixCardProps {
  messageId: string;
  sessionId: string;
  data: ComparisonMatrixCardData & { agentName: string; agentRole: string };
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

function ComparisonMatrixCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: ComparisonMatrixCardProps) {
  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName}
      agentRole={data.agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="comparison_matrix"
      status={status}
      editable={false}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      <ComparisonMatrixCardBody data={data} />
    </ResultCardShell>
  );
}

const ratingColors: Record<string, string> = {
  full: '#22c55e',
  partial: '#f59e0b',
  none: '#ef4444',
  planned: '#3b82f6',
  unknown: '#9ca3af',
};

const ratingLabels: Record<string, string> = {
  full: 'Full',
  partial: 'Partial',
  none: 'None',
  planned: 'Planned',
  unknown: '?',
};

function RatingDot({ rating }: { rating: string }) {
  const color = ratingColors[rating] ?? '#9ca3af';
  const isCheck = rating === 'full';
  const isX = rating === 'none';
  const isPlanned = rating === 'planned';

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 20,
        height: 20,
        borderRadius: '50%',
        backgroundColor: isPlanned ? 'transparent' : `${color}18`,
        border: isPlanned ? `1.5px dashed ${color}` : 'none',
        flexShrink: 0,
      }}
      title={ratingLabels[rating] ?? rating}
    >
      {isCheck ? (
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M2 5L4.5 7.5L8 3" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : isX ? (
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M3 3L7 7M7 3L3 7" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      ) : isPlanned ? (
        <div
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            border: `1.5px dashed ${color}`,
          }}
        />
      ) : (
        <div
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            backgroundColor: color,
          }}
        />
      )}
    </div>
  );
}

function ComparisonMatrixCardBody({ data }: { data: ComparisonMatrixCardData }) {
  const features = Array.isArray(data.features) ? data.features : [];
  const competitors = Array.isArray(data.competitors) ? data.competitors : [];
  const allColumns = [data.ourProduct, ...competitors];

  // Generic data detection (T013)
  const GENERIC_PATTERNS = [
    /^competitor\s+[a-z]$/i,
    /^(company|brand)\s+\d+$/i,
    /^(option|choice)\s+[a-z\d]+$/i,
  ];
  const hasGenericData = competitors.some((c: string) =>
    GENERIC_PATTERNS.some(p => p.test(c))
  );

  // Check if any ratings are "planned"
  const hasPlannedRatings = features.some((f: any) =>
    Object.values(f.ratings || {}).includes('planned')
  );
  const advantages = Array.isArray(data.insights?.advantages) ? data.insights.advantages : [];
  const gaps = Array.isArray(data.insights?.gaps) ? data.insights.gaps : [];
  const recommendations = Array.isArray(data.insights?.recommendations) ? data.insights.recommendations : [];

  return (
    <>
      {/* Empty state */}
      {(features.length === 0 || competitors.length === 0) && (
        <div style={{ padding: '16px', textAlign: 'center', color: 'var(--stone)', fontStyle: 'italic', fontSize: 12 }}>
          No comparison data available
        </div>
      )}

      {/* Generic data warning */}
      {hasGenericData && features.length > 0 && (
        <div
          style={{
            fontSize: 11,
            color: '#b45309',
            backgroundColor: 'rgba(245, 158, 11, 0.08)',
            borderRadius: 6,
            padding: '6px 10px',
            marginBottom: 10,
            border: '1px solid rgba(245, 158, 11, 0.15)',
          }}
        >
          Some competitor data may be incomplete
        </div>
      )}

      {features.length > 0 && competitors.length > 0 && (
        <>
      {/* Title */}
      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', marginBottom: 12 }}>
        {data.title}
      </div>

      {/* Comparison table */}
      <div
        style={{
          overflowX: 'auto',
          marginBottom: 12,
          borderRadius: 8,
          border: '1px solid var(--whisper)',
        }}
      >
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: 12,
            minWidth: allColumns.length * 80 + 120,
          }}
        >
          <thead>
            <tr>
              <th
                style={{
                  textAlign: 'left',
                  padding: '8px 12px',
                  borderBottom: '1px solid var(--whisper)',
                  backgroundColor: 'rgba(0,0,0,0.02)',
                  color: 'var(--stone)',
                  fontWeight: 600,
                  fontSize: 11,
                  textTransform: 'uppercase',
                  letterSpacing: '0.03em',
                }}
              >
                Feature
              </th>
              {allColumns.map((col, colIdx) => (
                <th
                  key={colIdx}
                  style={{
                    textAlign: 'center',
                    padding: '8px 10px',
                    borderBottom: '1px solid var(--whisper)',
                    backgroundColor: colIdx === 0 ? 'rgba(97, 114, 243, 0.06)' : 'rgba(0,0,0,0.02)',
                    color: colIdx === 0 ? 'var(--accent)' : 'var(--ink)',
                    fontWeight: 600,
                    fontSize: 11,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {features.map((feature, fIdx) => (
              <tr
                key={fIdx}
                style={{
                  borderBottom: fIdx < features.length - 1 ? '1px solid var(--whisper)' : undefined,
                }}
              >
                <td
                  style={{
                    padding: '8px 12px',
                    color: 'var(--ink)',
                    fontWeight: 500,
                    fontSize: 12,
                  }}
                >
                  {feature.name}
                </td>
                {allColumns.map((col, colIdx) => {
                  const rating = feature.ratings?.[col] ?? 'unknown';
                  return (
                    <td
                      key={colIdx}
                      style={{
                        textAlign: 'center',
                        padding: '6px 10px',
                        backgroundColor: colIdx === 0 ? 'rgba(97, 114, 243, 0.03)' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'center' }}>
                        <RatingDot rating={rating} />
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
        {Object.entries(ratingColors).map(([key, color]) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: color }} />
            <span style={{ fontSize: 10, color: 'var(--stone)', textTransform: 'capitalize' }}>
              {ratingLabels[key]}
            </span>
          </div>
        ))}
      </div>

      {/* Planned rating footnote */}
      {hasPlannedRatings && (
        <div style={{ fontSize: 10, color: '#3b82f6', fontStyle: 'italic', marginBottom: 8 }}>
          &#9676; Planned — features in product vision, not yet implemented
        </div>
      )}

      {/* Insights — compact 1-line bullets */}
      {(advantages.length > 0 || gaps.length > 0 || recommendations.length > 0) && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            padding: '10px 12px',
            backgroundColor: 'rgba(0,0,0,0.02)',
            borderRadius: 8,
            border: '1px solid var(--whisper)',
          }}
        >
          {/* Advantages */}
          {advantages.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Advantages
              </div>
              {advantages.map((adv, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
                    <path d="M20 6L9 17L4 12" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span
                    style={{
                      fontSize: 13,
                      color: 'var(--ink)',
                      lineHeight: 1.3,
                    }}
                  >
                    {adv}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Gaps */}
          {gaps.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Gaps
              </div>
              {gaps.map((gap, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
                    <path d="M12 9V13M12 17H12.01M10.29 3.86L1.82 18A2 2 0 0 0 3.54 21H20.46A2 2 0 0 0 22.18 18L13.71 3.86A2 2 0 0 0 10.29 3.86Z" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span
                    style={{
                      fontSize: 13,
                      color: 'var(--ink)',
                      lineHeight: 1.3,
                    }}
                  >
                    {gap}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Recommendations */}
          {recommendations.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Recommendations
              </div>
              {recommendations.map((rec, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
                    <path d="M5 12H19M19 12L12 5M19 12L12 19" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span
                    style={{
                      fontSize: 13,
                      color: 'var(--ink)',
                      lineHeight: 1.3,
                    }}
                  >
                    {rec}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
        </>
      )}
    </>
  );
}

export const ComparisonMatrixCard = React.memo(ComparisonMatrixCardInner);
