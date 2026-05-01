'use client';

import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { ResultCardShell } from './ResultCardShell';

// ── Verdict configuration ────────────────────────────────────────────────────

const VERDICT_CONFIG: Record<string, { color: string; bg: string; icon: typeof CheckCircle2; label: string }> = {
  Proceed: { color: '#10B981', bg: 'rgba(16,185,129,0.1)', icon: CheckCircle2, label: 'Proceed' },
  Investigate: { color: '#F59E0B', bg: 'rgba(245,158,11,0.1)', icon: AlertTriangle, label: 'Investigate' },
  Pivot: { color: '#EF4444', bg: 'rgba(239,68,68,0.1)', icon: XCircle, label: 'Pivot' },
};

function getScoreColor(score: number): string {
  if (score >= 70) return '#10B981';
  if (score >= 40) return '#F59E0B';
  return '#EF4444';
}

// ── Types ────────────────────────────────────────────────────────────────────

interface SynthesisCardData {
  summary?: string;
  bottomLine?: string;
  overallScore?: number;
  overallVerdict?: string;
  keyActions?: string[];
  actionItems?: string[];
  specialistHighlights?: Array<{ agent: string; highlight: string }>;
  agentName?: string;
  agentRole?: string;
}

interface SynthesisCardProps {
  messageId: string;
  sessionId: string;
  content: string;
  data?: SynthesisCardData | null;
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

function SynthesisCardInner({
  messageId,
  sessionId,
  content,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: SynthesisCardProps) {
  const actions = data?.actionItems ?? data?.keyActions ?? [];
  const highlights = data?.specialistHighlights ?? [];
  const hasStructuredHeader = typeof data?.overallScore === 'number' || data?.overallVerdict;
  const bottomLine = data?.bottomLine ?? data?.summary;

  // Resolve verdict config (fall back to Investigate if unknown value)
  const verdictKey = data?.overallVerdict ?? '';
  const verdict = VERDICT_CONFIG[verdictKey] ?? null;
  const VerdictIcon = verdict?.icon;

  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName="Summary"
      agentRole="Product Manager"
      agentColor={agentColor || '#6172f3'}
      agentId={agentId}
      cardType="pm_synthesis"
      status={status}
      editable={false}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      <div style={{ paddingLeft: 2 }}>

        {/* ── Structured header: score badge + verdict pill ──────────── */}
        {hasStructuredHeader && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            paddingBottom: 14,
            marginBottom: 14,
            borderBottom: '1px solid var(--whisper)',
          }}>
            {/* Score badge */}
            {typeof data?.overallScore === 'number' && (
              <div style={{ position: 'relative', width: 64, height: 64, flexShrink: 0 }}>
                <svg viewBox="0 0 64 64" width="64" height="64">
                  <circle
                    cx="32" cy="32" r="27"
                    fill="none"
                    stroke="var(--whisper)"
                    strokeWidth="5"
                  />
                  <circle
                    cx="32" cy="32" r="27"
                    fill="none"
                    stroke={getScoreColor(data.overallScore)}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={`${(data.overallScore / 100) * 169.6} 169.6`}
                    transform="rotate(-90 32 32)"
                    style={{ transition: 'stroke-dasharray 0.5s ease' }}
                  />
                </svg>
                <div style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <span style={{
                    fontSize: 20,
                    fontWeight: 700,
                    color: getScoreColor(data.overallScore),
                    lineHeight: 1,
                  }}>
                    {data.overallScore}
                  </span>
                  <span style={{ fontSize: 9, color: 'var(--stone)', fontWeight: 500 }}>/ 100</span>
                </div>
              </div>
            )}

            {/* Verdict pill + bottom line */}
            <div style={{ flex: 1, minWidth: 0 }}>
              {verdict && VerdictIcon && (
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '3px 10px',
                  borderRadius: 16,
                  backgroundColor: verdict.bg,
                  color: verdict.color,
                  fontSize: 12,
                  fontWeight: 600,
                  marginBottom: bottomLine ? 6 : 0,
                }}>
                  <VerdictIcon size={13} />
                  {verdict.label}
                </div>
              )}
              {bottomLine && (
                <p style={{
                  fontSize: 14,
                  fontWeight: 600,
                  color: 'var(--ink)',
                  lineHeight: 1.5,
                  margin: 0,
                }}>
                  {bottomLine}
                </p>
              )}
            </div>
          </div>
        )}

        {/* ── Fallback: legacy synthesis label + prose text ──────────── */}
        {!hasStructuredHeader && (
          <>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                backgroundColor: 'rgba(97, 114, 243, 0.08)',
                borderRadius: 8,
                padding: '3px 10px',
                marginBottom: 10,
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 2l2.09 6.26L20.18 9.27l-5.09 3.71L17.18 19.24 12 15.77l-5.18 3.47 2.09-6.26L3.82 9.27l6.09-1.01L12 2z"
                  fill="var(--accent)"
                  opacity={0.8}
                />
              </svg>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', letterSpacing: '0.02em' }}>
                SYNTHESIS
              </span>
            </div>

            <p style={{ fontSize: 13, lineHeight: 1.7, color: 'var(--ink)', margin: '0 0 12px' }}>
              {content}
            </p>
          </>
        )}

        {/* ── Bottom line (when structured header exists but bottomLine was shown above,
             still render content as secondary text if it differs from bottomLine) ──── */}
        {hasStructuredHeader && content && content !== bottomLine && (
          <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--ink)', margin: '0 0 12px' }}>
            {content}
          </p>
        )}

        {/* ── Action items / key actions — numbered list ────────────── */}
        {actions.length > 0 && (
          <div style={{
            marginBottom: highlights.length > 0 ? 12 : 0,
            paddingBottom: highlights.length > 0 ? 12 : 0,
            borderBottom: highlights.length > 0 ? '1px solid var(--whisper)' : 'none',
          }}>
            <div style={{
              fontSize: 11,
              fontWeight: 600,
              color: 'var(--stone)',
              marginBottom: 8,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}>
              {hasStructuredHeader ? 'Priority Actions' : 'Next Steps'}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {actions.map((action, i) => (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                  }}
                >
                  <div style={{
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    backgroundColor: 'rgba(97,114,243,0.1)',
                    color: 'var(--accent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 11,
                    fontWeight: 700,
                    flexShrink: 0,
                    marginTop: 1,
                  }}>
                    {i + 1}
                  </div>
                  <span style={{
                    fontSize: 13,
                    color: 'var(--ink)',
                    lineHeight: 1.5,
                  }}>
                    {action}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Specialist highlights — compact labeled chips ──────────── */}
        {highlights.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {highlights.map((h, i) => (
              <div
                key={i}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 11,
                  borderRadius: 10,
                  padding: '3px 10px',
                  backgroundColor: 'rgba(97,114,243,0.06)',
                  border: '1px solid rgba(97,114,243,0.12)',
                }}
              >
                <span style={{ fontWeight: 600, color: 'var(--accent)' }}>{h.agent}</span>
                <span style={{ color: 'var(--stone)' }}>{h.highlight}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ResultCardShell>
  );
}

export const SynthesisCard = React.memo(SynthesisCardInner);
