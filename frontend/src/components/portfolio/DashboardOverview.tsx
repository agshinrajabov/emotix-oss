'use client';

import { ScoreTrendChart } from './ScoreTrendChart';
import { Trophy, TrendingUp, Layers } from 'lucide-react';

interface Idea {
  id: string;
  name: string;
  overallScore: number | null;
  stage: string;
  createdAt: string;
}

function scoreColor(score: number): string {
  if (score <= 3) return '#ef4444';
  if (score <= 5) return '#f59e0b';
  if (score <= 7) return '#3b82f6';
  return '#22c55e';
}

const STAGE_COLORS: Record<string, string> = {
  validate: '#22c55e',
  research: '#3b82f6',
  design: '#8b5cf6',
  build: '#f59e0b',
  launch: '#ef4444',
  measure: '#6b7280',
  discovery: '#6b7280',
};

export function DashboardOverview({ ideas }: { ideas: Idea[] }) {
  // Empty state
  if (ideas.length === 0) {
    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        padding: '64px 24px', textAlign: 'center', gap: 12,
      }}>
        <Layers size={40} style={{ color: 'var(--whisper)' }} />
        <h2 style={{ fontSize: 18, fontWeight: 600, color: 'var(--ink)', margin: 0 }}>No ideas validated yet</h2>
        <p style={{ fontSize: 13, color: 'var(--stone)', margin: 0 }}>Start by describing your startup idea</p>
        <a
          href="/chat/new"
          style={{
            marginTop: 8, padding: '8px 20px', borderRadius: 8,
            backgroundColor: 'var(--accent)', color: '#fff',
            fontSize: 13, fontWeight: 600, textDecoration: 'none',
          }}
        >
          Validate your first idea
        </a>
      </div>
    );
  }

  const scored = ideas.filter(i => i.overallScore != null);
  const total = ideas.length;
  const avgScore = scored.length > 0
    ? Math.round(scored.reduce((s, i) => s + (i.overallScore ?? 0), 0) / scored.length * 10) / 10
    : 0;
  const best = scored.length > 0
    ? scored.reduce((b, i) => (i.overallScore ?? 0) > (b.overallScore ?? 0) ? i : b, scored[0])
    : null;

  // Stage distribution
  const stageCounts: Record<string, number> = {};
  ideas.forEach(i => { stageCounts[i.stage] = (stageCounts[i.stage] ?? 0) + 1; });

  // Trend data
  const trendData = scored.map(i => ({
    date: i.createdAt,
    score: i.overallScore ?? 0,
    name: i.name.slice(0, 30),
  }));

  return (
    <div style={{
      display: 'grid', gridTemplateColumns: '1fr 1fr 1fr',
      gap: 16, padding: '20px 0',
      borderBottom: '1px solid var(--whisper)', marginBottom: 20,
    }}>
      {/* Metrics */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 32, fontWeight: 700, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{total}</span>
          <span style={{ fontSize: 12, color: 'var(--stone)' }}>ideas validated</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 24, fontWeight: 700, color: scoreColor(avgScore), fontVariantNumeric: 'tabular-nums' }}>{avgScore}</span>
          <span style={{ fontSize: 12, color: 'var(--stone)' }}>avg score</span>
        </div>
        {best && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '8px 12px', borderRadius: 8,
            backgroundColor: 'rgba(34, 197, 94, 0.06)', border: '1px solid rgba(34, 197, 94, 0.15)',
          }}>
            <Trophy size={14} style={{ color: '#22c55e' }} />
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}>{best.name.slice(0, 25)}</div>
              <div style={{ fontSize: 11, color: '#22c55e', fontWeight: 600 }}>{best.overallScore}/10</div>
            </div>
          </div>
        )}
      </div>

      {/* Trend Chart */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <TrendingUp size={12} style={{ color: 'var(--stone)' }} />
          <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Score Trend</span>
        </div>
        <ScoreTrendChart data={trendData} />
      </div>

      {/* Stage Distribution */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Stages</span>
        <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: 'var(--whisper)' }}>
          {Object.entries(stageCounts).map(([stage, count]) => (
            <div
              key={stage}
              style={{
                width: `${(count / total) * 100}%`,
                backgroundColor: STAGE_COLORS[stage] ?? '#6b7280',
                minWidth: 4,
              }}
              title={`${stage}: ${count}`}
            />
          ))}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {Object.entries(stageCounts).map(([stage, count]) => (
            <div key={stage} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: STAGE_COLORS[stage] ?? '#6b7280' }} />
              <span style={{ fontSize: 11, color: 'var(--stone)', textTransform: 'capitalize' }}>{stage} ({count})</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
