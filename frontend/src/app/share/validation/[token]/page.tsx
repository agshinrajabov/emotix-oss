'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

// ── Types (mirroring API response) ──────────────────────────────────────────

interface DimensionScore {
  score: number;
  label: string;
  justification: string;
}

interface Scores {
  demandStrength: DimensionScore;
  competitionDensity: DimensionScore;
  willingnessToPay: DimensionScore;
  marketTiming: DimensionScore;
  accessibility: DimensionScore;
}

interface Recommendation {
  type: string;
  title: string;
  body: string;
  priority: string;
}

interface Evidence {
  sourceCategory: string;
  sourceUrl: string;
  sourceTitle: string;
  snippet: string;
  publishedAt: string | null;
  sentiment: string;
  evidenceType: string;
}

interface PublicReport {
  id: string;
  ideaDescription: string;
  overallScore: number;
  overallLabel: string;
  scores: Scores;
  recommendations: Recommendation[];
  evidence: Evidence[];
  evidenceStats: { totalResults: number; bySource: Record<string, number>; sourcesWithResults: number };
  createdAt: string;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function scoreColor(score: number): string {
  if (score <= 3) return '#ef4444';
  if (score <= 5) return '#f59e0b';
  if (score <= 7) return '#3b82f6';
  return '#22c55e';
}

function scoreBg(score: number): string {
  if (score <= 3) return '#fef2f2';
  if (score <= 5) return '#fffbeb';
  if (score <= 7) return '#eff6ff';
  return '#f0fdf4';
}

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

const REC_ICONS: Record<string, string> = {
  opportunity: '\uD83D\uDCA1',
  warning: '\u26A0\uFE0F',
  pivot: '\u21AA\uFE0F',
  next_step: '\uD83D\uDE80',
};

const PRIORITY_STYLES: Record<string, { bg: string; text: string }> = {
  high: { bg: '#fef2f2', text: '#ef4444' },
  medium: { bg: '#fffbeb', text: '#f59e0b' },
  low: { bg: '#f3f4f6', text: '#9ca3af' },
};

const REC_BORDER: Record<string, string> = {
  opportunity: '#22c55e',
  warning: '#f59e0b',
  pivot: '#3b82f6',
  next_step: '#6366f1',
};

// ── OG Meta Tags (client-side, updates <head> dynamically) ──────────────────

function useOgMeta(report: PublicReport | null) {
  useEffect(() => {
    if (!report) return;

    const ogTitle = `Market Validation Report \u2014 Emotix`;
    const ogDescription = `Score: ${report.overallScore}/10 \u2014 ${report.overallLabel}. ${report.evidenceStats?.totalResults ?? 0} evidence items from live internet searches.`;

    document.title = ogTitle;

    const setMeta = (property: string, content: string) => {
      let el = document.querySelector(`meta[property="${property}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute('property', property);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    setMeta('og:title', ogTitle);
    setMeta('og:description', ogDescription);
    setMeta('og:type', 'article');
    setMeta('og:url', window.location.href);
    setMeta('og:site_name', 'Emotix');
  }, [report]);
}

// ── Page Component ───────────────────────────────────────────────────────────

export default function PublicValidationPage() {
  const params = useParams();
  const token = params?.token as string;

  const [report, setReport] = useState<PublicReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.emotix.co';
    fetch(`${apiUrl}/api/validation/public/${token}`)
      .then((r) => (r.ok ? r.json() : Promise.reject('Report not found or link expired')))
      .then((data) => setReport(data))
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [token]);

  useOgMeta(report);

  if (loading) {
    return (
      <div style={pageWrap}>
        <div style={cardStyle}>
          <div style={{ textAlign: 'center', padding: 60, color: '#9ca3af', fontSize: 15 }}>Loading report...</div>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div style={pageWrap}>
        <div style={cardStyle}>
          <div style={{ textAlign: 'center', padding: 60 }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>404</div>
            <div style={{ fontSize: 16, color: '#6b7280', marginBottom: 24 }}>
              {error || 'Report not found'}
            </div>
            <a
              href="https://emotix.co"
              style={{ color: '#6172f3', textDecoration: 'none', fontWeight: 600, fontSize: 14 }}
            >
              Go to Emotix
            </a>
          </div>
        </div>
      </div>
    );
  }

  const overallColor = scoreColor(report.overallScore);
  const overallBg = scoreBg(report.overallScore);

  const dimensions: { key: string; label: string; data: DimensionScore }[] = report.scores
    ? [
        { key: 'demandStrength', label: 'Demand Strength', data: report.scores.demandStrength },
        { key: 'competitionDensity', label: 'Competition', data: report.scores.competitionDensity },
        { key: 'willingnessToPay', label: 'Willingness to Pay', data: report.scores.willingnessToPay },
        { key: 'marketTiming', label: 'Market Timing', data: report.scores.marketTiming },
        { key: 'accessibility', label: 'Accessibility', data: report.scores.accessibility },
      ]
    : [];

  // Group evidence by source
  const evidenceBySource = (() => {
    const map = new Map<string, Evidence[]>();
    for (const ev of report.evidence || []) {
      const list = map.get(ev.sourceCategory) || [];
      list.push(ev);
      map.set(ev.sourceCategory, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  })();

  return (
    <div style={pageWrap}>
      {/* ── Branding Header ── */}
      <div style={{ maxWidth: 800, margin: '0 auto', padding: '32px 24px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <a href="https://emotix.co" style={{ textDecoration: 'none' }}>
            <span style={{ fontSize: 26, fontWeight: 800, color: '#6172f3', letterSpacing: '-0.02em' }}>Emotix</span>
            <span style={{ display: 'block', fontSize: 12, color: '#9ca3af', marginTop: 1 }}>
              AI-Powered Market Validation
            </span>
          </a>
          <span style={{ fontSize: 12, color: '#9ca3af' }}>Market Validation Report</span>
        </div>
      </div>

      <div style={cardStyle}>
        {/* ── Idea ── */}
        <div style={{ fontSize: 15, color: '#374151', lineHeight: 1.6, marginBottom: 24 }}>
          {report.ideaDescription}
        </div>

        {/* ── Overall Score ── */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 24,
            padding: '24px 28px',
            borderRadius: 16,
            background: overallBg,
            border: `2px solid ${overallColor}30`,
            marginBottom: 28,
          }}
        >
          <div
            style={{
              width: 88,
              height: 88,
              borderRadius: '50%',
              background: overallColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: `0 4px 12px ${overallColor}33`,
            }}
          >
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: '50%',
                background: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span style={{ fontSize: 36, fontWeight: 800, color: overallColor, lineHeight: 1 }}>
                {report.overallScore}
              </span>
            </div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: '#9ca3af', fontWeight: 600, textTransform: 'uppercase' as const, letterSpacing: '0.05em', marginBottom: 2 }}>
              Validation Score
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, color: overallColor }}>{report.overallLabel}</div>
            {report.evidenceStats && (
              <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 4 }}>
                Based on <strong style={{ color: '#374151' }}>{report.evidenceStats.totalResults}</strong> evidence items from <strong style={{ color: '#374151' }}>{report.evidenceStats.sourcesWithResults}</strong> sources
              </div>
            )}
          </div>
        </div>

        {/* ── Dimension Breakdown ── */}
        {dimensions.length > 0 && (
          <div style={{ marginBottom: 28 }}>
            <SectionTitle>Score Breakdown</SectionTitle>
            <div style={{ display: 'flex', flexDirection: 'column' as const, gap: 8 }}>
              {dimensions.map(({ key, label, data: dim }) => {
                const pct = (dim.score / 10) * 100;
                return (
                  <div key={key} style={{ borderRadius: 8, border: '1px solid #e5e7eb', padding: '10px 14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ fontSize: 13, fontWeight: 500, color: '#374151' }}>{label}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 11, fontWeight: 600, color: scoreColor(dim.score), padding: '1px 6px', borderRadius: 4, background: scoreBg(dim.score) }}>
                          {dim.label}
                        </span>
                        <span style={{ fontSize: 16, fontWeight: 700, color: scoreColor(dim.score) }}>{dim.score}</span>
                      </div>
                    </div>
                    <div style={{ height: 4, borderRadius: 2, background: '#e5e7eb' }}>
                      <div style={{ height: '100%', borderRadius: 2, background: scoreColor(dim.score), width: `${pct}%` }} />
                    </div>
                    <div style={{ marginTop: 8, fontSize: 12, color: '#6b7280', lineHeight: 1.5 }}>
                      {dim.justification}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Recommendations ── */}
        {report.recommendations && report.recommendations.length > 0 && (
          <div style={{ marginBottom: 28 }}>
            <SectionTitle>Recommendations</SectionTitle>
            {[...report.recommendations]
              .sort((a, b) => {
                const order: Record<string, number> = { high: 0, medium: 1, low: 2 };
                return (order[a.priority] ?? 1) - (order[b.priority] ?? 1);
              })
              .map((rec, idx) => {
                const icon = REC_ICONS[rec.type] || '\uD83D\uDCCC';
                const priority = PRIORITY_STYLES[rec.priority] || PRIORITY_STYLES.medium;
                const borderColor = REC_BORDER[rec.type] || '#e5e7eb';
                return (
                  <div
                    key={idx}
                    style={{
                      borderRadius: 8,
                      border: '1px solid #e5e7eb',
                      borderLeft: `4px solid ${borderColor}`,
                      padding: '12px 14px',
                      marginBottom: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <span style={{ fontSize: 15 }}>{icon}</span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#111827', flex: 1 }}>{rec.title}</span>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          padding: '2px 8px',
                          borderRadius: 4,
                          background: priority.bg,
                          color: priority.text,
                          textTransform: 'uppercase' as const,
                        }}
                      >
                        {rec.priority}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.6, whiteSpace: 'pre-wrap' as const }}>{rec.body}</div>
                  </div>
                );
              })}
          </div>
        )}

        {/* ── Evidence ── */}
        {evidenceBySource.length > 0 && (
          <div style={{ marginBottom: 28 }}>
            <SectionTitle>Evidence ({report.evidence.length} items)</SectionTitle>
            {evidenceBySource.map(([source, items]) => {
              const sourceLabel = SOURCE_LABELS[source] || source;
              return (
                <div key={source} style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '2px 10px',
                        borderRadius: 4,
                        background: '#6172f310',
                        color: '#6172f3',
                        fontSize: 11,
                        fontWeight: 700,
                        textTransform: 'uppercase' as const,
                        letterSpacing: '0.03em',
                      }}
                    >
                      {sourceLabel}
                    </span>
                    <span style={{ fontSize: 12, color: '#9ca3af' }}>
                      {items.length} item{items.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  {items.slice(0, 5).map((ev, idx) => (
                    <div
                      key={idx}
                      style={{
                        borderRadius: 6,
                        border: '1px solid #f3f4f6',
                        padding: '8px 12px',
                        marginBottom: 6,
                        fontSize: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                        <span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            background: SENTIMENT_COLORS[ev.sentiment] || '#9ca3af',
                            flexShrink: 0,
                            display: 'inline-block',
                          }}
                        />
                        <span style={{ fontSize: 10, color: '#9ca3af', textTransform: 'capitalize' as const }}>{ev.sentiment}</span>
                      </div>
                      <a
                        href={ev.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: '#6172f3', textDecoration: 'none', fontWeight: 500, fontSize: 12, display: 'block', marginBottom: 4 }}
                      >
                        {ev.sourceTitle}
                      </a>
                      <div style={{ fontSize: 11, color: '#6b7280', fontStyle: 'italic' as const, lineHeight: 1.4 }}>
                        &ldquo;{ev.snippet}&rdquo;
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}

        {/* ── Generated date ── */}
        <div style={{ fontSize: 11, color: '#d1d5db', textAlign: 'right' as const }}>
          Generated {new Date(report.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
        </div>
      </div>

      {/* ── CTA Banner ── */}
      <div
        style={{
          maxWidth: 800,
          margin: '28px auto 48px',
          padding: '32px 40px',
          borderRadius: 16,
          background: 'linear-gradient(135deg, #6172f3, #4f5ed9)',
          textAlign: 'center' as const,
          boxShadow: '0 4px 16px rgba(97,114,243,0.25)',
        }}
      >
        <div style={{ fontSize: 22, fontWeight: 700, color: '#ffffff', marginBottom: 8, lineHeight: 1.3 }}>
          Validate Your Own Startup Idea — Free
        </div>
        <div style={{ fontSize: 15, color: '#c7d2fe', marginBottom: 20, maxWidth: 500, margin: '0 auto 20px' }}>
          Get an evidence-based validation score using real-time data from Reddit, G2, Product Hunt, and 7+ other sources
        </div>
        <a
          href="https://app.emotix.co/signup?utm_source=share&utm_medium=validation_report"
          style={{
            display: 'inline-block',
            padding: '14px 36px',
            borderRadius: 10,
            background: '#ffffff',
            color: '#6172f3',
            fontWeight: 700,
            fontSize: 16,
            textDecoration: 'none',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
          }}
        >
          Start validating now
        </a>
        <div style={{ fontSize: 12, color: '#a5b4fc', marginTop: 10 }}>
          No credit card required
        </div>
      </div>
    </div>
  );
}

// ── Styled helpers ───────────────────────────────────────────────────────────

const pageWrap: React.CSSProperties = {
  minHeight: '100vh',
  background: '#f9fafb',
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  color: '#111827',
};

const cardStyle: React.CSSProperties = {
  maxWidth: 800,
  margin: '24px auto 0',
  padding: '32px',
  background: '#ffffff',
  borderRadius: 16,
  boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
  border: '1px solid #e5e7eb',
};

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 12,
        fontWeight: 700,
        color: '#9ca3af',
        textTransform: 'uppercase' as const,
        letterSpacing: '0.05em',
        marginBottom: 12,
      }}
    >
      {children}
    </div>
  );
}
