'use client';

import React, { useState, useCallback } from 'react';
import { apiClient } from '@/lib/api/client';

interface ComparisonIdea {
  projectId: string;
  projectName: string;
  overallScore: number;
  overallLabel: string;
  scores: Record<string, { score: number; label: string }>;
  evidenceCount: number;
}

interface IdeaComparisonViewProps {
  ideas: ComparisonIdea[];
  recommendation: string | null;
  onClose?: () => void;
  comparisonId?: string;
}

const DIMENSION_LABELS: Record<string, string> = {
  demandStrength: 'Demand',
  competitionDensity: 'Competition',
  willingnessToPay: 'WTP',
  marketTiming: 'Timing',
  accessibility: 'Access',
};

function scoreColor(score: number): string {
  if (score <= 3) return '#ef4444';
  if (score <= 5) return '#f59e0b';
  if (score <= 7) return '#3b82f6';
  return '#22c55e';
}

export function IdeaComparisonView({
  ideas,
  recommendation,
  onClose,
  comparisonId,
}: IdeaComparisonViewProps) {
  const [shareStatus, setShareStatus] = useState<'idle' | 'copying' | 'copied' | 'error'>('idle');

  const handleExport = useCallback(() => {
    if (!comparisonId) return;
    window.open(`${apiClient.defaults.baseURL}/api/portfolio/comparisons/${comparisonId}/export?format=pdf`, '_blank');
  }, [comparisonId]);

  const handleShare = useCallback(async () => {
    if (!comparisonId) return;
    setShareStatus('copying');
    try {
      const resp = await apiClient.post(`/api/portfolio/comparisons/${comparisonId}/share`);
      const shareUrl = resp.data?.shareUrl;
      if (shareUrl) {
        await navigator.clipboard.writeText(shareUrl);
        setShareStatus('copied');
        setTimeout(() => setShareStatus('idle'), 2000);
      } else {
        setShareStatus('error');
        setTimeout(() => setShareStatus('idle'), 2000);
      }
    } catch (e) {
      console.error('Share failed', e);
      setShareStatus('error');
      setTimeout(() => setShareStatus('idle'), 2000);
    }
  }, [comparisonId]);

  // Find winner (highest overall score)
  const winner = ideas.reduce(
    (best, idea) => (idea.overallScore > best.overallScore ? idea : best),
    ideas[0]
  );

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
      }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink)', margin: 0 }}>
          Idea Comparison
        </h2>
        <div style={{ display: 'flex', gap: 8 }}>
          {comparisonId && (
            <>
              <button
                onClick={handleExport}
                style={{
                  padding: '5px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--whisper)',
                  background: 'transparent',
                  fontSize: 12,
                  cursor: 'pointer',
                  color: 'var(--stone)',
                }}
              >
                Export PDF
              </button>
              <button
                onClick={handleShare}
                disabled={shareStatus === 'copying'}
                style={{
                  padding: '5px 12px',
                  borderRadius: 6,
                  border: `1px solid ${shareStatus === 'copied' ? '#22c55e' : shareStatus === 'error' ? '#ef4444' : 'var(--whisper)'}`,
                  background: shareStatus === 'copied' ? '#f0fdf4' : shareStatus === 'error' ? '#fef2f2' : 'transparent',
                  fontSize: 12,
                  cursor: shareStatus === 'copying' ? 'wait' : 'pointer',
                  color: shareStatus === 'copied' ? '#22c55e' : shareStatus === 'error' ? '#ef4444' : 'var(--stone)',
                  transition: 'all 0.2s',
                }}
              >
                {shareStatus === 'copying' ? 'Sharing...' : shareStatus === 'copied' ? 'Copied!' : shareStatus === 'error' ? 'Failed' : 'Share'}
              </button>
            </>
          )}
          {onClose && (
            <button
              onClick={onClose}
              style={{
                padding: '5px 12px',
                borderRadius: 6,
                border: '1px solid var(--whisper)',
                background: 'transparent',
                fontSize: 12,
                cursor: 'pointer',
                color: 'var(--stone)',
              }}
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* Overall Scores */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${ideas.length}, 1fr)`,
        gap: 12,
        marginBottom: 20,
      }}>
        {ideas.map(idea => {
          const isWinner = idea.projectId === winner.projectId;
          return (
            <div
              key={idea.projectId}
              style={{
                padding: 16,
                borderRadius: 12,
                textAlign: 'center',
                border: `2px solid ${isWinner ? scoreColor(idea.overallScore) : 'var(--whisper)'}`,
                backgroundColor: isWinner
                  ? `${scoreColor(idea.overallScore)}08`
                  : 'var(--paper)',
              }}
            >
              {isWinner && (
                <div style={{
                  fontSize: 10,
                  fontWeight: 700,
                  color: scoreColor(idea.overallScore),
                  marginBottom: 4,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}>
                  Winner
                </div>
              )}
              <div style={{
                fontSize: 13,
                fontWeight: 600,
                color: 'var(--ink)',
                marginBottom: 6,
              }}>
                {idea.projectName}
              </div>
              <div style={{
                fontSize: 36,
                fontWeight: 700,
                color: scoreColor(idea.overallScore),
                lineHeight: 1,
              }}>
                {idea.overallScore}
              </div>
              <div style={{
                fontSize: 12,
                color: scoreColor(idea.overallScore),
                fontWeight: 500,
                marginTop: 2,
              }}>
                {idea.overallLabel}
              </div>
              <div style={{
                fontSize: 10,
                color: 'var(--stone)',
                marginTop: 6,
              }}>
                {idea.evidenceCount} evidence items
              </div>
            </div>
          );
        })}
      </div>

      {/* Dimension Comparison */}
      <div style={{ marginBottom: 20 }}>
        <div style={{
          fontSize: 12,
          fontWeight: 600,
          color: 'var(--stone)',
          textTransform: 'uppercase',
          letterSpacing: '0.03em',
          marginBottom: 8,
        }}>
          Dimension Comparison
        </div>
        {Object.keys(DIMENSION_LABELS).map(dim => {
          const scores = ideas.map(i => i.scores[dim]?.score ?? 0);
          const bestScore = Math.max(...scores);
          const isTied = scores.filter(s => s === bestScore).length > 1;

          return (
            <div
              key={dim}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginBottom: 6,
                padding: '6px 0',
              }}
            >
              <div style={{
                width: 70,
                fontSize: 11,
                fontWeight: 500,
                color: 'var(--stone)',
                flexShrink: 0,
              }}>
                {DIMENSION_LABELS[dim]}
              </div>
              {ideas.map(idea => {
                const score = idea.scores[dim]?.score ?? 0;
                const isBest = score === bestScore && !isTied;
                return (
                  <div
                    key={idea.projectId}
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <div style={{
                      flex: 1,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: 'var(--whisper)',
                    }}>
                      <div style={{
                        height: '100%',
                        borderRadius: 3,
                        width: `${score * 10}%`,
                        backgroundColor: scoreColor(score),
                        transition: 'width 0.5s',
                      }} />
                    </div>
                    <span style={{
                      fontSize: 12,
                      fontWeight: isBest ? 700 : 500,
                      color: isBest ? scoreColor(score) : 'var(--stone)',
                      minWidth: 20,
                      textAlign: 'right',
                      fontVariantNumeric: 'tabular-nums',
                    }}>
                      {score}
                    </span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div style={{
        display: 'flex',
        gap: 16,
        marginBottom: 20,
        paddingBottom: 16,
        borderBottom: '1px solid var(--whisper)',
      }}>
        {ideas.map((idea) => (
          <div key={idea.projectId} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              backgroundColor: scoreColor(idea.overallScore),
            }} />
            <span style={{ fontSize: 11, color: 'var(--stone)' }}>
              {idea.projectName}
            </span>
          </div>
        ))}
      </div>

      {/* Recommendation */}
      {recommendation && (
        <div style={{
          padding: 16,
          borderRadius: 12,
          backgroundColor: 'rgba(97,114,243,0.06)',
          border: '1px solid rgba(97,114,243,0.15)',
        }}>
          <div style={{
            fontSize: 12,
            fontWeight: 600,
            color: 'var(--accent)',
            marginBottom: 6,
            textTransform: 'uppercase',
            letterSpacing: '0.03em',
          }}>
            AI Recommendation
          </div>
          <div style={{
            fontSize: 13,
            color: 'var(--ink)',
            lineHeight: 1.6,
          }}>
            {recommendation}
          </div>
        </div>
      )}
    </div>
  );
}
