'use client';

import React, { useState, useEffect } from 'react';
import { apiClient } from '@/lib/api/client';
import { UserPlus, TrendingUp, DollarSign, Banknote, BarChart3, Rocket, ClipboardList } from 'lucide-react';

interface ScorePoint {
  date: string;
  score: number;
  label: string;
  isRevalidation: boolean;
}

interface TimelineEvent {
  date: string;
  type: string;
  severity: string;
  title: string;
  description: string;
  status: string;
}

interface MarketTimelineProps {
  projectId: string;
}

const SEVERITY_COLORS: Record<string, string> = {
  critical: '#ef4444',
  high: '#f59e0b',
  medium: '#3b82f6',
  low: '#9ca3af',
};

const TYPE_ICONS: Record<string, React.ReactNode> = {
  new_competitor: <UserPlus size={14} />,
  discussion_spike: <TrendingUp size={14} />,
  pricing_change: <DollarSign size={14} />,
  funding: <Banknote size={14} />,
  score_change: <BarChart3 size={14} />,
  new_launch: <Rocket size={14} />,
};

export function MarketTimeline({ projectId }: MarketTimelineProps) {
  const [scoreHistory, setScoreHistory] = useState<ScorePoint[]>([]);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient.get(`/api/validation/projects/${projectId}/market-timeline`)
      .then(resp => {
        const data = resp.data;
        setScoreHistory(data?.scoreHistory || []);
        setTimeline(data?.timeline || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [projectId]);

  if (loading) return <div style={{ fontSize: 12, color: 'var(--stone)', padding: 16 }}>Loading timeline...</div>;
  if (scoreHistory.length === 0 && timeline.length === 0) return null;

  // Simple sparkline from score history
  const maxScore = 10;
  const sparklineWidth = 200;
  const sparklineHeight = 40;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Score Trend */}
      {scoreHistory.length >= 2 && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 8 }}>
            Score Trend
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <svg width={sparklineWidth} height={sparklineHeight} viewBox={`0 0 ${sparklineWidth} ${sparklineHeight}`}>
              <polyline
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2"
                points={scoreHistory.map((p, i) => {
                  const x = (i / (scoreHistory.length - 1)) * sparklineWidth;
                  const y = sparklineHeight - (p.score / maxScore) * sparklineHeight;
                  return `${x},${y}`;
                }).join(' ')}
              />
              {scoreHistory.map((p, i) => {
                const x = (i / (scoreHistory.length - 1)) * sparklineWidth;
                const y = sparklineHeight - (p.score / maxScore) * sparklineHeight;
                return <circle key={i} cx={x} cy={y} r="3" fill={p.isRevalidation ? '#f59e0b' : 'var(--accent)'} />;
              })}
            </svg>
            <div style={{ fontSize: 11, color: 'var(--stone)' }}>
              {scoreHistory[0].score} → {scoreHistory[scoreHistory.length - 1].score}
              {scoreHistory[scoreHistory.length - 1].score > scoreHistory[0].score && ' \u2191'}
              {scoreHistory[scoreHistory.length - 1].score < scoreHistory[0].score && ' \u2193'}
            </div>
          </div>
        </div>
      )}

      {/* Timeline Events */}
      {timeline.length > 0 && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 8 }}>
            Market Changes ({timeline.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {timeline.slice(0, 10).map((event, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex', alignItems: 'flex-start', gap: 8,
                  padding: '8px 10px', borderRadius: 6,
                  borderLeft: `3px solid ${SEVERITY_COLORS[event.severity] || '#9ca3af'}`,
                  backgroundColor: `${SEVERITY_COLORS[event.severity] || '#9ca3af'}08`,
                }}
              >
                <span style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', color: 'var(--stone)' }}>{TYPE_ICONS[event.type] || <ClipboardList size={14} />}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}>{event.title}</div>
                  <div style={{ fontSize: 11, color: 'var(--stone)', lineHeight: 1.4, marginTop: 2 }}>
                    {event.description.substring(0, 120)}{event.description.length > 120 ? '...' : ''}
                  </div>
                </div>
                <span style={{ fontSize: 10, color: 'var(--stone)', flexShrink: 0 }}>
                  {new Date(event.date).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
