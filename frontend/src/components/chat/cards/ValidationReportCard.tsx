'use client';

import React, { useState, useEffect } from 'react';
import { ResultCardShell } from './ResultCardShell';
import type {
  ValidationReportCardData,
  ValidationDimensionScoreData,
  ValidationRecommendationData,
  ValidationEvidenceData,
} from '@/types/chat';
import { MarketTimeline } from '@/components/portfolio/MarketTimeline';
import { MVPBuilder } from '@/components/portfolio/MVPBuilder';
import { FounderJourney } from '@/components/portfolio/FounderJourney';
import { apiClient } from '@/lib/api/client';
import { Lightbulb, AlertTriangle, ArrowRightLeft, Rocket, Pin } from 'lucide-react';
import { useChatStore } from '@/lib/store/chatStore';

interface ValidationReportCardProps {
  messageId: string;
  sessionId: string;
  data: ValidationReportCardData;
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

// ── Score color mapping ──────────────────────────────────────────────────────

function scoreColor(score: number): string {
  if (score <= 3) return '#ef4444'; // red
  if (score <= 5) return '#f59e0b'; // amber
  if (score <= 7) return '#3b82f6'; // blue
  return '#22c55e'; // green
}

function scoreBg(score: number): string {
  if (score <= 3) return '#ef444415';
  if (score <= 5) return '#f59e0b15';
  if (score <= 7) return '#3b82f615';
  return '#22c55e15';
}

// ── Source category icons ────────────────────────────────────────────────────

const SOURCE_LABELS: Record<string, string> = {
  reddit: 'Reddit',
  hackernews: 'Hacker News',
  producthunt: 'Product Hunt',
  g2: 'G2',
  capterra: 'Capterra',
  appstore: 'App Store',
  playstore: 'Play Store',
  crunchbase: 'Crunchbase',
  twitter: 'Twitter/X',
  other: 'Web',
};

const SENTIMENT_COLORS: Record<string, string> = {
  positive: '#22c55e',
  negative: '#ef4444',
  neutral: '#9ca3af',
  mixed: '#f59e0b',
};

const REC_ICONS: Record<string, React.ReactNode> = {
  opportunity: <Lightbulb size={14} />,
  warning: <AlertTriangle size={14} />,
  pivot: <ArrowRightLeft size={14} />,
  next_step: <Rocket size={14} />,
};

const PRIORITY_COLORS: Record<string, { bg: string; text: string }> = {
  high: { bg: '#ef444420', text: '#ef4444' },
  medium: { bg: '#f59e0b20', text: '#f59e0b' },
  low: { bg: '#9ca3af20', text: '#9ca3af' },
};

// ── Main Component ───────────────────────────────────────────────────────────

function ValidationReportCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: ValidationReportCardProps) {
  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName || 'Market Validator'}
      agentRole={data.agentRole || 'market_validator'}
      agentColor={agentColor}
      agentId={agentId}
      cardType="validation_report"
      status={status}
      editable={false}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      <ValidationReportBody data={data} sessionId={sessionId} />
    </ResultCardShell>
  );
}

function ValidationReportBody({ data, sessionId }: { data: ValidationReportCardData; sessionId: string }) {
  const [expandedDimension, setExpandedDimension] = useState<string | null>(null);
  const safeOverallScore = typeof data.overallScore === 'number' ? data.overallScore : 0;

  const dimensions = data.scores ? [
    { key: 'demandStrength', label: 'Demand Strength', data: data.scores.demandStrength },
    { key: 'competitionDensity', label: 'Market Openness', data: data.scores.competitionDensity },
    { key: 'willingnessToPay', label: 'Willingness to Pay', data: data.scores.willingnessToPay },
    { key: 'marketTiming', label: 'Market Timing', data: data.scores.marketTiming },
    { key: 'accessibility', label: 'Accessibility', data: data.scores.accessibility },
  ] : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* ── Founder Journey ── */}
      {data.projectId && <FounderJourney projectId={data.projectId} />}

      {/* ── Overall Score ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          padding: '16px 20px',
          borderRadius: 12,
          backgroundColor: scoreBg(safeOverallScore),
          border: `1px solid ${scoreColor(safeOverallScore)}25`,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          {/* Then vs Now for re-validations */}
          {data.previousScore != null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ fontSize: 11, color: 'var(--stone)', padding: '2px 8px', borderRadius: 4, backgroundColor: 'var(--whisper)' }}>
                Previous: {data.previousScore}/10
              </div>
              <span style={{
                fontSize: 14,
                color: safeOverallScore > data.previousScore ? '#22c55e' : safeOverallScore < data.previousScore ? '#ef4444' : 'var(--stone)',
              }}>
                {safeOverallScore > data.previousScore ? '\u2191' : safeOverallScore < data.previousScore ? '\u2193' : '\u2192'}
                {Math.abs(safeOverallScore - data.previousScore).toFixed(1)}
              </span>
            </div>
          )}
          <div
            style={{
              fontSize: 42,
              fontWeight: 700,
              color: scoreColor(safeOverallScore),
              lineHeight: 1,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {safeOverallScore}
          </div>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12, color: 'var(--stone)', fontWeight: 500, marginBottom: 2 }}>
            VALIDATION SCORE
          </div>
          <div style={{ fontSize: 18, fontWeight: 600, color: scoreColor(safeOverallScore) }}>
            {data.overallLabel}
          </div>
          {data.ideaDescription && (
            <div style={{ fontSize: 11, color: 'var(--stone)', marginTop: 2, lineHeight: 1.3 }}>
              {data.ideaDescription.length > 60 ? data.ideaDescription.substring(0, 60) + '...' : data.ideaDescription}
            </div>
          )}
        </div>
        {data.evidenceStats && (
          <InfoTooltip
            totalResults={data.evidenceStats.totalResults}
            sourcesWithResults={data.evidenceStats.sourcesWithResults}
            executionTimeMs={data.executionTimeMs}
          />
        )}
      </div>

      {/* ── Dimension Breakdown ── */}
      {dimensions.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
            Score Breakdown
          </div>
          {dimensions.map(({ key, label, data: dim }) => (
            <DimensionBar
              key={key}
              label={label}
              dim={dim}
              expanded={expandedDimension === key}
              onToggle={() => setExpandedDimension(expandedDimension === key ? null : key)}
            />
          ))}
        </div>
      )}

      {/* ── Recommendations (sorted by priority: high > medium > low) ── */}
      {data.recommendations && data.recommendations.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
            Recommendations
          </div>
          {[...data.recommendations]
            .sort((a, b) => {
              const order: Record<string, number> = { high: 0, medium: 1, low: 2 };
              return (order[a.priority] ?? 1) - (order[b.priority] ?? 1);
            })
            .map((rec, idx) => (
              <RecommendationItem key={idx} rec={rec} />
            ))}
        </div>
      )}

      {/* Suggested Next Steps — now handled by dynamic AI suggestions via SuggestionChips */}

      {/* ── Source Warning ── */}
      {data.sourceWarning && (
        <div
          style={{
            fontSize: 12,
            color: '#f59e0b',
            backgroundColor: '#f59e0b10',
            border: '1px solid #f59e0b30',
            borderRadius: 6,
            padding: '6px 10px',
          }}
        >
          {data.sourceWarning}
        </div>
      )}

      {/* Evidence and Search Queries hidden — internal data, not user-facing */}

      {/* ── Actions ── */}
      {data.reportId && (
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <ShareExportButton
            label="Share"
            icon="link"
            onClick={async () => {
              try {
                const resp = await apiClient.post(`/api/validation/reports/${data.reportId}/share`);
                const shareUrl = resp.data?.shareUrl;
                await navigator.clipboard.writeText(shareUrl);
                // Briefly flash the button text to confirm
                const el = document.getElementById(`share-btn-${data.reportId}`);
                if (el) {
                  el.textContent = 'Copied!';
                  setTimeout(() => { el.textContent = 'Share'; }, 2000);
                }
              } catch (e) {
                console.error('Share failed', e);
              }
            }}
            id={`share-btn-${data.reportId}`}
          />
          <ShareExportButton
            label="Export PDF"
            icon="download"
            onClick={() => {
              window.open(`${apiClient.defaults.baseURL}/api/validation/reports/${data.reportId}/export?format=pdf`, '_blank');
            }}
          />
        </div>
      )}

      {/* ── Evidence indicator ── */}
      {data.evidence && data.evidence.length > 0 && (
        <div style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 4 }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 12 2 2 4-4" /><circle cx="12" cy="12" r="10" />
          </svg>
          All scores backed by {data.evidence?.length ?? 0} classified evidence items from {data.evidenceStats?.totalResults ?? 0} search results
        </div>
      )}

      {/* ── Execution time ── */}
      {data.executionTimeMs && (
        <div style={{ fontSize: 11, color: 'var(--stone)', textAlign: 'right' }}>
          Completed in {Math.round(data.executionTimeMs / 1000)}s
        </div>
      )}

      {/* ── MVP Builder ── */}
      {(data as any).projectId && safeOverallScore >= 6 && (
        <MVPBuilder
          projectId={(data as any).projectId}
          onStepStart={async (_step, prompt, displayContent) => {
            const { setIsLoading, appendMessage, replaceMessage, removeMessage } = useChatStore.getState();
            setIsLoading(true);

            // Show short user-friendly message in chat, send full evidence prompt to backend
            const shortMessage = displayContent || prompt.split('\n')[0].slice(0, 100);
            const optimisticId = `optimistic-mvp-${Date.now()}`;
            appendMessage({
              id: optimisticId,
              senderType: 'user',
              content: shortMessage,
              cardType: null,
              cardData: null,
              agentName: null,
              agentRole: null,
              agentId: null,
              mentions: null,
              status: null,
              timestamp: new Date().toISOString(),
              deliverableGroupId: null,
              deliverableSequence: null,
            });

            try {
              const { sendMessage } = await import('@/lib/api/sessions');
              const { userMessage } = await sendMessage(sessionId, { content: prompt, narrowScope: true, displayContent: shortMessage });
              replaceMessage(optimisticId, {
                ...userMessage,
                content: shortMessage, // Show short text, not the full evidence prompt
                deliverableGroupId: null,
                deliverableSequence: null,
              });
            } catch (e) {
              console.error('MVP step failed', e);
              removeMessage(optimisticId);
              setIsLoading(false);
            }
          }}
        />
      )}

      {/* ── Market Watch ── */}
      {data.reportId && <MarketWatchSection reportId={data.reportId} projectId={data.projectId} ideaDescription={data.ideaDescription} />}

      {/* ── Market Timeline ── */}
      {(data as any).projectId && <MarketTimeline projectId={(data as any).projectId} />}
    </div>
  );
}

// ── Sub-components ───────────────────────────────────────────────────────────

/**
 * Renders text with numbers (and their adjacent words) bolded.
 * E.g. "12 Reddit threads" -> <b>12 Reddit threads</b>
 * Matches patterns like "12 complaints", "$29/mo", "4.5+/5", "1.5x"
 */
function BoldNumbers({ text }: { text: string }) {
  // Match: number (with optional $, decimals, commas) followed by optional unit words
  const parts = text.split(/(\$?[\d,]+(?:\.\d+)?(?:\/\w+)?(?:x)?\s+\w+(?:\s+\w+)?)/g);
  return (
    <>
      {parts.map((part, i) => {
        // Check if this part starts with a number or $
        if (/^[\$\d]/.test(part)) {
          return <strong key={i}>{part}</strong>;
        }
        return <React.Fragment key={i}>{part}</React.Fragment>;
      })}
    </>
  );
}

function InfoTooltip({ totalResults, sourcesWithResults, executionTimeMs }: {
  totalResults: number;
  sourcesWithResults: number;
  executionTimeMs?: number;
}) {
  const [hovered, setHovered] = useState(false);
  const execSeconds = executionTimeMs ? Math.round(executionTimeMs / 1000) : null;

  return (
    <div
      style={{ textAlign: 'right', position: 'relative' }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div style={{ fontSize: 11, color: 'var(--stone)' }}>
        {totalResults} search results
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
        <span style={{ fontSize: 11, color: 'var(--stone)' }}>
          {sourcesWithResults} sources
        </span>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 14,
            height: 14,
            borderRadius: '50%',
            backgroundColor: 'var(--whisper)',
            fontSize: 9,
            fontWeight: 700,
            color: 'var(--stone)',
            cursor: 'help',
          }}
        >
          i
        </span>
      </div>
      {hovered && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            right: 0,
            marginTop: 4,
            padding: '8px 12px',
            borderRadius: 8,
            backgroundColor: 'var(--ink)',
            color: 'var(--paper)',
            fontSize: 11,
            lineHeight: 1.5,
            whiteSpace: 'nowrap',
            zIndex: 10,
            boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
          }}
        >
          Based on {totalResults} search results from {sourcesWithResults} sources.
          {execSeconds != null && ` Completed in ${execSeconds}s.`}
        </div>
      )}
    </div>
  );
}

function DimensionBar({
  label,
  dim,
  expanded,
  onToggle,
}: {
  label: string;
  dim: ValidationDimensionScoreData;
  expanded: boolean;
  onToggle: () => void;
}) {
  const pct = (dim.score / 10) * 100;

  return (
    <div
      style={{
        borderRadius: 8,
        border: '1px solid var(--whisper)',
        padding: '8px 12px',
        cursor: 'pointer',
      }}
      onClick={onToggle}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink)' }}>{label}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: scoreColor(dim.score),
              padding: '1px 6px',
              borderRadius: 4,
              backgroundColor: scoreBg(dim.score),
            }}
          >
            {dim.label}
          </span>
          <span style={{ fontSize: 16, fontWeight: 700, color: scoreColor(dim.score), fontVariantNumeric: 'tabular-nums' }}>
            {dim.score}
          </span>
        </div>
      </div>
      {/* Progress bar */}
      <div style={{ height: 4, borderRadius: 2, backgroundColor: 'var(--whisper)' }}>
        <div
          style={{
            height: '100%',
            borderRadius: 2,
            backgroundColor: scoreColor(dim.score),
            width: `${pct}%`,
            transition: 'width 0.5s ease-out',
          }}
        />
      </div>
      {/* Justification (expanded) — numbers are bolded for emphasis */}
      {expanded && (
        <div style={{ marginTop: 8, fontSize: 12, color: 'var(--stone)', lineHeight: 1.5 }}>
          <BoldNumbers text={dim.justification} />
        </div>
      )}
    </div>
  );
}

const REC_BORDER_COLORS: Record<string, string> = {
  opportunity: '#22c55e',
  warning: '#f59e0b',
  pivot: '#3b82f6',
  next_step: '#6366f1',
};

function RecommendationItem({ rec }: { rec: ValidationRecommendationData }) {
  const icon = REC_ICONS[rec.type] || <Pin size={14} />;
  const priorityStyle = PRIORITY_COLORS[rec.priority] || PRIORITY_COLORS.medium;
  const borderColor = REC_BORDER_COLORS[rec.type] || 'var(--whisper)';

  return (
    <div
      style={{
        borderRadius: 8,
        border: '1px solid var(--whisper)',
        borderLeft: `3px solid ${borderColor}`,
        padding: '10px 12px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <span style={{ fontSize: 14, display: 'inline-flex', alignItems: 'center' }}>{icon}</span>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', flex: 1 }}>{rec.title}</span>
        <span
          style={{
            fontSize: 10,
            fontWeight: 600,
            padding: '2px 6px',
            borderRadius: 4,
            backgroundColor: priorityStyle.bg,
            color: priorityStyle.text,
            textTransform: 'uppercase',
          }}
        >
          {rec.priority}
        </span>
      </div>
      <div style={{ fontSize: 12, color: 'var(--stone)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{rec.body}</div>
    </div>
  );
}

// ── Relative time helper ──────────────────────────────────────────────────────

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);
  const diffWeeks = Math.floor(diffDays / 7);
  const diffMonths = Math.floor(diffDays / 30);
  const diffYears = Math.floor(diffDays / 365);

  if (diffYears > 0) return `${diffYears} year${diffYears > 1 ? 's' : ''} ago`;
  if (diffMonths > 0) return `${diffMonths} month${diffMonths > 1 ? 's' : ''} ago`;
  if (diffWeeks > 0) return `${diffWeeks} week${diffWeeks > 1 ? 's' : ''} ago`;
  if (diffDays > 0) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  if (diffHours > 0) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  if (diffMin > 0) return `${diffMin} minute${diffMin > 1 ? 's' : ''} ago`;
  return 'just now';
}

// ── Evidence grouped by source ───────────────────────────────────────────────

function EvidenceBySource({ evidence }: { evidence: ValidationEvidenceData[] }) {
  const [expandedSources, setExpandedSources] = useState<Set<string>>(new Set());

  // Group evidence by sourceCategory
  const grouped = React.useMemo(() => {
    const map = new Map<string, ValidationEvidenceData[]>();
    for (const ev of evidence) {
      const list = map.get(ev.sourceCategory) || [];
      list.push(ev);
      map.set(ev.sourceCategory, list);
    }
    // Sort by count descending
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [evidence]);

  const toggleSource = (source: string) => {
    setExpandedSources((prev) => {
      const next = new Set(prev);
      if (next.has(source)) next.delete(source);
      else next.add(source);
      return next;
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* Source coverage summary */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, fontSize: 11, color: 'var(--stone)' }}>
        <span style={{ fontWeight: 600 }}>Sources:</span>
        {grouped.map(([source, items], idx) => (
          <span key={source}>
            {SOURCE_LABELS[source] || source} ({items.length}){idx < grouped.length - 1 ? ' \u00B7' : ''}
          </span>
        ))}
      </div>

      {/* Collapsible source sections */}
      {grouped.map(([source, items]) => {
        const isExpanded = expandedSources.has(source);
        const sourceLabel = SOURCE_LABELS[source] || source;

        return (
          <div key={source} style={{ borderRadius: 6, border: '1px solid var(--whisper)' }}>
            <button
              onClick={() => toggleSource(source)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                width: '100%',
                padding: '8px 10px',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 500,
                color: 'var(--ink)',
                textAlign: 'left',
              }}
            >
              <span style={{ fontSize: 10, color: 'var(--stone)' }}>{isExpanded ? '\u25BE' : '\u25B8'}</span>
              <span>{sourceLabel}</span>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  padding: '1px 6px',
                  borderRadius: 8,
                  backgroundColor: 'var(--whisper)',
                  color: 'var(--stone)',
                  marginLeft: 'auto',
                }}
              >
                {items.length}
              </span>
            </button>
            {isExpanded && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '0 10px 8px 10px' }}>
                {items.map((ev, idx) => (
                  <EvidenceRow key={idx} evidence={ev} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function EvidenceRow({ evidence }: { evidence: ValidationEvidenceData }) {
  const sentimentColor = SENTIMENT_COLORS[evidence.sentiment] || SENTIMENT_COLORS.neutral;

  return (
    <div
      style={{
        borderRadius: 6,
        border: '1px solid var(--whisper)',
        padding: '8px 10px',
        fontSize: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            backgroundColor: sentimentColor,
            flexShrink: 0,
          }}
        />
        <span style={{ fontSize: 10, color: 'var(--stone)', textTransform: 'capitalize' }}>
          {evidence.sentiment}
        </span>
        {evidence.publishedAt && (
          <span style={{ fontSize: 10, color: 'var(--stone)', marginLeft: 'auto' }}>
            {formatRelativeTime(evidence.publishedAt)}
          </span>
        )}
      </div>
      <a
        href={evidence.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          fontSize: 12,
          fontWeight: 500,
          color: 'var(--accent)',
          textDecoration: 'none',
          display: 'block',
          marginBottom: 4,
        }}
      >
        {evidence.sourceTitle}
      </a>
      <div style={{ fontSize: 11, color: 'var(--stone)', lineHeight: 1.4, fontStyle: 'italic' }}>
        &ldquo;{evidence.snippet}&rdquo;
      </div>
    </div>
  );
}

// ── Share / Export action button ─────────────────────────────────────────────

function ShareExportButton({
  label,
  icon,
  onClick,
  id,
}: {
  label: string;
  icon: 'link' | 'download';
  onClick: () => void;
  id?: string;
}) {
  const [hovered, setHovered] = useState(false);

  const iconSvg =
    icon === 'link'
      ? (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
        )
      : (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        );

  return (
    <button
      id={id}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '5px 12px',
        borderRadius: 6,
        border: '1px solid var(--whisper)',
        background: hovered ? 'var(--whisper)' : 'transparent',
        cursor: 'pointer',
        fontSize: 12,
        fontWeight: 500,
        color: 'var(--stone)',
        transition: 'background 0.15s ease',
      }}
    >
      {iconSvg}
      <span>{label}</span>
    </button>
  );
}

// ── Market Watch toggle section ──────────────────────────────────────────────

const FREQUENCY_OPTIONS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Biweekly' },
] as const;

function MarketWatchSection({ projectId }: {
  reportId?: string;
  projectId?: string;
  ideaDescription?: string;
}) {
  const [enabled, setEnabled] = useState(false);
  const [frequency, setFrequency] = useState<'daily' | 'weekly' | 'biweekly'>('weekly');
  const [loading, setLoading] = useState(false);
  const [nextScan, setNextScan] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Check current status on mount
  useEffect(() => {
    if (!projectId) return;
    apiClient.get(`/api/validation/projects/${projectId}/market-watch`)
      .then(resp => {
        const data = resp.data;
        if (data && data.status === 'active') {
          setEnabled(true);
          setNextScan(data.nextRunAt ? new Date(data.nextRunAt).toLocaleDateString() : null);
        }
      })
      .catch(() => {});
  }, [projectId]);

  const handleToggle = async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);

    try {
      if (enabled) {
        // Get watch ID first, then delete
        const statusResp = await apiClient.get(`/api/validation/projects/${projectId}/market-watch`);
        const watch = statusResp.data;
        if (watch?.id) {
          await apiClient.delete(`/api/validation/market-watch/${watch.id}`);
        }
        setEnabled(false);
        setNextScan(null);
      } else {
        const resp = await apiClient.post(`/api/validation/projects/${projectId}/market-watch`, {
          frequency,
          ideaDescription: 'Market watch',
          alertPreferences: { email: true, inApp: true },
        });
        const data = resp.data;
        setEnabled(true);
        setNextScan(data.nextRunAt ? new Date(data.nextRunAt).toLocaleDateString() : 'Scheduled');
      }
    } catch (e: any) {
      if (e?.response?.status === 402) {
        setError('Upgrade to Premium to enable Market Watch');
      } else {
        setError('Failed to update Market Watch');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        borderTop: '1px solid var(--whisper)',
        paddingTop: 14,
        marginTop: 4,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}>
            Market Watch
          </span>
        </div>

        {/* Toggle button */}
        <button
          onClick={handleToggle}
          disabled={loading}
          style={{
            padding: '4px 12px',
            borderRadius: 6,
            border: enabled ? '1px solid var(--error)' : '1px solid var(--accent)',
            background: enabled ? 'transparent' : 'var(--accent)',
            color: enabled ? 'var(--error)' : '#fff',
            fontSize: 11,
            fontWeight: 600,
            cursor: loading ? 'wait' : 'pointer',
            opacity: loading ? 0.6 : 1,
            transition: 'all 0.15s ease',
          }}
        >
          {loading ? 'Enabling...' : enabled ? 'Disable' : 'Enable'}
        </button>
      </div>

      {/* Frequency selector (shown when disabled, to configure before enabling) */}
      {!enabled && (
        <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
          {FREQUENCY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setFrequency(opt.value)}
              style={{
                padding: '3px 10px',
                borderRadius: 4,
                border: frequency === opt.value ? '1px solid var(--accent)' : '1px solid var(--whisper)',
                background: frequency === opt.value ? 'var(--accent)' + '15' : 'transparent',
                color: frequency === opt.value ? 'var(--accent)' : 'var(--stone)',
                fontSize: 11,
                fontWeight: 500,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* Active status */}
      {enabled && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 11,
            color: 'var(--stone)',
          }}
        >
          <span
            style={{
              display: 'inline-block',
              width: 6,
              height: 6,
              borderRadius: '50%',
              backgroundColor: '#22c55e',
            }}
          />
          <span>Active</span>
          <span style={{ color: 'var(--whisper)' }}>|</span>
          <span style={{ textTransform: 'capitalize' }}>{frequency}</span>
          {nextScan && (
            <>
              <span style={{ color: 'var(--whisper)' }}>|</span>
              <span>Next scan: {nextScan}</span>
            </>
          )}
        </div>
      )}

      {!enabled && !error && (
        <div style={{ fontSize: 11, color: 'var(--stone)', lineHeight: 1.4 }}>
          Automatically re-run market validation on a schedule and get alerts when competitors, discussions, or scores change.
        </div>
      )}

      {error && (
        <div style={{ fontSize: 11, color: 'var(--error)', lineHeight: 1.4, marginTop: 4 }}>
          {error}
        </div>
      )}
    </div>
  );
}

// SuggestedNextSteps removed — replaced by dynamic AI suggestions via SuggestionChips (057)

export const ValidationReportCard = React.memo(ValidationReportCardInner);

// Exported to prevent unused warnings — these are available for future use
export { EvidenceBySource, EvidenceRow, formatRelativeTime };
