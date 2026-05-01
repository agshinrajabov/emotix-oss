'use client';

import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ResultCardShell } from './ResultCardShell';
import { CheckCircle2, AlertTriangle, XCircle, ArrowRight, ChevronDown } from 'lucide-react';
import type { ValidationScorecardData } from '@/types/chat';

interface ValidationScorecardCardProps {
  data: ValidationScorecardData & {
    agentName?: string;
    agentRole?: string;
  };
  messageId: string;
  sessionId: string;
  status: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
  onScrollToCard?: (messageId: string) => void;
}

const VERDICT_CONFIG = {
  Proceed: { color: '#22c55e', bg: 'rgba(34,197,94,0.1)', icon: CheckCircle2, label: 'Proceed' },
  Investigate: { color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', icon: AlertTriangle, label: 'Investigate' },
  Pivot: { color: '#ef4444', bg: 'rgba(239,68,68,0.1)', icon: XCircle, label: 'Pivot' },
};

const CONFIDENCE_CONFIG: Record<string, { color: string; bg: string; label: string }> = {
  high: { color: '#22c55e', bg: 'rgba(34,197,94,0.1)', label: 'High Confidence' },
  medium: { color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', label: 'Medium Confidence' },
  low: { color: '#ef4444', bg: 'rgba(239,68,68,0.1)', label: 'Low Confidence' },
};

const PRIORITY_DOT: Record<string, string> = {
  high: '#ef4444',
  medium: '#f59e0b',
  low: '#9ca3af',
};

function getScoreColor(score: number): string {
  if (score >= 70) return '#22c55e';
  if (score >= 40) return '#f59e0b';
  return '#ef4444';
}

function getSeverityConfig(severity: 'high' | 'medium' | 'low') {
  if (severity === 'high') return { color: '#ef4444', bg: 'rgba(239,68,68,0.1)', label: 'HIGH' };
  if (severity === 'medium') return { color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', label: 'MED' };
  return { color: '#9ca3af', bg: 'rgba(156,163,175,0.1)', label: 'LOW' };
}

function ValidationScorecardCardInner({
  data,
  messageId,
  sessionId,
  status,
  agentColor,
  agentId,
  onAgentMention,
  onScrollToCard,
}: ValidationScorecardCardProps) {
  const verdict = VERDICT_CONFIG[data.overallVerdict] ?? VERDICT_CONFIG.Investigate;
  const VerdictIcon = verdict.icon;
  const safeScore = typeof data.overallScore === 'number' ? data.overallScore : 0;
  const scoreColor = getScoreColor(safeScore);
  const confidenceConfig = data.confidence ? CONFIDENCE_CONFIG[data.confidence] : null;

  const [expandedDimensions, setExpandedDimensions] = useState<Set<number>>(new Set());

  const toggleDimension = useCallback((index: number) => {
    setExpandedDimensions(prev => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  }, []);

  return (
    <ResultCardShell
      cardType="product_validation"
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName ?? 'Validation'}
      agentRole={data.agentRole ?? 'product_manager'}
      status={status}
      agentColor={agentColor}
      agentId={agentId ?? null}
      onAgentMention={onAgentMention}
      editable={false}
    >
      {/* ── Key Finding (shown above score if available) ──────────── */}
      {data.keyFinding && (
        <div style={{
          padding: '16px 0',
          borderBottom: '1px solid var(--whisper)',
          display: 'flex',
          gap: 12,
        }}>
          <div style={{
            width: 3,
            borderRadius: 2,
            backgroundColor: 'var(--accent)',
            flexShrink: 0,
          }} />
          <div style={{ flex: 1 }}>
            <span style={{
              fontSize: 15,
              fontWeight: 600,
              color: 'var(--ink)',
              lineHeight: 1.5,
            }}>
              {data.keyFinding}
            </span>
            {confidenceConfig && (
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                marginLeft: 8,
                fontSize: 11,
                fontWeight: 600,
                color: confidenceConfig.color,
                backgroundColor: confidenceConfig.bg,
                borderRadius: 10,
                padding: '2px 8px',
                verticalAlign: 'middle',
              }}>
                {confidenceConfig.label}
              </span>
            )}
          </div>
        </div>
      )}

      {/* ── Overall Score + Verdict ──────────────────────────────────── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 20,
        padding: '16px 0',
        borderBottom: '1px solid var(--whisper)',
      }}>
        {/* Score circle */}
        <div style={{ position: 'relative', width: 80, height: 80, flexShrink: 0 }}>
          <svg viewBox="0 0 80 80" width="80" height="80">
            <circle cx="40" cy="40" r="34" fill="none" stroke="var(--whisper)" strokeWidth="6" />
            <circle
              cx="40" cy="40" r="34"
              fill="none"
              stroke={scoreColor}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={`${(safeScore / 100) * 213.6} 213.6`}
              transform="rotate(-90 40 40)"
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
            <span style={{ fontSize: 24, fontWeight: 700, color: scoreColor, lineHeight: 1 }}>
              {safeScore}
            </span>
            <span style={{ fontSize: 10, color: 'var(--stone)', fontWeight: 500 }}>/ 100</span>
          </div>
        </div>

        {/* Verdict badge + bottom line */}
        <div style={{ flex: 1 }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 12px',
            borderRadius: 20,
            backgroundColor: verdict.bg,
            color: verdict.color,
            fontSize: 13,
            fontWeight: 600,
            marginBottom: 8,
          }}>
            <VerdictIcon size={14} />
            {verdict.label}
          </div>
          <p style={{ fontSize: 14, color: 'var(--ink)', lineHeight: 1.5, margin: 0 }}>
            {data.bottomLine}
          </p>
        </div>
      </div>

      {/* ── Priority Action Items (new — shown before dimensions) ──── */}
      {data.actionItems && data.actionItems.length > 0 && (
        <div style={{
          padding: '16px 0',
          borderBottom: '1px solid var(--whisper)',
        }}>
          <h4 style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 8px' }}>
            Priority Actions
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data.actionItems.map((item, i) => {
              const dotColor = PRIORITY_DOT[item.priority] ?? '#9ca3af';
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                  <div style={{
                    width: 20, height: 20, borderRadius: '50%',
                    backgroundColor: `${dotColor}15`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    marginTop: 1,
                  }}>
                    <div style={{
                      width: 8, height: 8, borderRadius: '50%',
                      backgroundColor: dotColor,
                    }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <span style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.5 }}>
                      {item.action}
                    </span>
                    {item.relatedAgent && (
                      <span style={{ fontSize: 11, color: 'var(--stone)', marginLeft: 6 }}>
                        via {item.relatedAgent}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Dimension Scores (accordion) ────────────────────────────── */}
      <div style={{ padding: '16px 0', display: 'flex', flexDirection: 'column', gap: 0 }}>
        {data.dimensions.map((dim, i) => {
          const dimColor = getScoreColor(dim.score);
          const isExpanded = expandedDimensions.has(i);
          return (
            <div key={i}>
              {/* Compact metric row */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => toggleDimension(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleDimension(i);
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  height: 40,
                  padding: '0 4px',
                  cursor: 'pointer',
                  borderRadius: 6,
                  transition: 'background-color 0.15s ease',
                  backgroundColor: isExpanded ? '#f9fafb' : 'transparent',
                  userSelect: 'none',
                }}
                onMouseEnter={(e) => {
                  if (!isExpanded) (e.currentTarget as HTMLDivElement).style.backgroundColor = '#f9fafb';
                }}
                onMouseLeave={(e) => {
                  if (!isExpanded) (e.currentTarget as HTMLDivElement).style.backgroundColor = 'transparent';
                }}
              >
                {/* Chevron */}
                <motion.div
                  animate={{ rotate: isExpanded ? 180 : 0 }}
                  transition={{ duration: 0.2 }}
                  style={{ flexShrink: 0, display: 'flex', alignItems: 'center' }}
                >
                  <ChevronDown size={14} color="var(--stone)" />
                </motion.div>

                {/* Dimension name */}
                <span style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: 'var(--ink)',
                  flexShrink: 0,
                  minWidth: 0,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: '40%',
                }}>
                  {dim.name}
                </span>

                {/* Score bar */}
                <div style={{
                  flex: 1,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: '#e7e7e9',
                  overflow: 'hidden',
                }}>
                  <div style={{
                    height: '100%',
                    width: `${dim.score}%`,
                    borderRadius: 3,
                    backgroundColor: dimColor,
                    transition: 'width 0.5s ease',
                  }} />
                </div>

                {/* Score number */}
                <span style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: dimColor,
                  minWidth: 28,
                  textAlign: 'right',
                  flexShrink: 0,
                }}>
                  {dim.score}
                </span>
              </div>

              {/* Accordion panel */}
              <AnimatePresence initial={false}>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25, ease: 'easeInOut' }}
                    style={{ overflow: 'hidden' }}
                  >
                    <div style={{
                      padding: '8px 12px 12px 28px',
                      backgroundColor: '#f9fafb',
                      borderRadius: '0 0 6px 6px',
                      marginBottom: 2,
                    }}>
                      <p style={{
                        fontSize: 12,
                        color: 'var(--stone)',
                        margin: 0,
                        lineHeight: 1.5,
                      }}>
                        {dim.rationale}
                      </p>
                      {dim.recommendation && (
                        <p style={{
                          fontSize: 12,
                          color: 'var(--accent)',
                          margin: '6px 0 0',
                          lineHeight: 1.5,
                          fontWeight: 500,
                        }}>
                          {dim.recommendation}
                        </p>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      {/* ── Risks ────────────────────────────────────────────────────── */}
      {data.risks && data.risks.length > 0 && (
        <div style={{
          padding: '16px 0',
          borderTop: '1px solid var(--whisper)',
        }}>
          <h4 style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 8px' }}>
            Risks
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data.risks.map((risk, i) => {
              const sev = getSeverityConfig(risk.severity);
              return (
                <div key={i} style={{
                  display: 'flex',
                  gap: 8,
                  alignItems: 'flex-start',
                }}>
                  <span style={{
                    fontSize: 10,
                    fontWeight: 700,
                    color: sev.color,
                    backgroundColor: sev.bg,
                    borderRadius: 4,
                    padding: '2px 6px',
                    flexShrink: 0,
                    marginTop: 2,
                  }}>
                    {sev.label}
                  </span>
                  <div>
                    <span style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.5 }}>{risk.risk}</span>
                    {risk.mitigation && (
                      <p style={{ fontSize: 12, color: 'var(--stone)', margin: '2px 0 0', lineHeight: 1.5 }}>
                        Mitigation: {risk.mitigation}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Validation Actions (fallback when no actionItems) ────────── */}
      {(!data.actionItems || data.actionItems.length === 0) && data.validationActions && data.validationActions.length > 0 && (
        <div style={{
          padding: '16px 0',
          borderTop: '1px solid var(--whisper)',
        }}>
          <h4 style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 8px' }}>
            Next Steps to Validate
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {data.validationActions.map((action, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <div style={{
                  width: 20, height: 20, borderRadius: '50%',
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
                <span style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.5 }}>{action}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Specialist References (clickable cross-links) ────────── */}
      {data.cardReferences && data.cardReferences.length > 0 && (
        <div style={{
          padding: '16px 0',
          borderTop: '1px solid var(--whisper)',
        }}>
          <h4 style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 8px' }}>
            Based On
          </h4>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {data.cardReferences.map((ref, i) => (
              <button
                key={i}
                onClick={() => onScrollToCard?.(ref.messageId)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '4px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--whisper)',
                  backgroundColor: 'var(--paper)',
                  cursor: onScrollToCard ? 'pointer' : 'default',
                  fontFamily: 'inherit',
                  fontSize: 12,
                  color: 'var(--accent)',
                  fontWeight: 500,
                  transition: 'border-color 0.15s, background-color 0.15s',
                }}
              >
                {ref.referenceLabel}
                <ArrowRight size={12} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Data Quality ──────────────────────────────────────────────── */}
      {data.dataQuality && (
        <div style={{
          padding: '8px 12px',
          borderRadius: 8,
          backgroundColor: 'rgba(156,163,175,0.06)',
          marginTop: 8,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}>
          <span style={{ fontSize: 11, color: 'var(--stone)', fontWeight: 500 }}>
            Data completeness: {data.dataQuality.completeness}%
          </span>
          {data.dataQuality.gaps && data.dataQuality.gaps.length > 0 && (
            <span style={{ fontSize: 11, color: 'var(--stone)' }}>
              · Gaps: {data.dataQuality.gaps.join(', ')}
            </span>
          )}
        </div>
      )}
    </ResultCardShell>
  );
}

export const ValidationScorecardCard = React.memo(ValidationScorecardCardInner);
