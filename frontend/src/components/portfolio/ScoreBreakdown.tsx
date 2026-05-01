'use client';

function scoreColor(score: number): string {
  if (score <= 3) return '#ef4444';
  if (score <= 5) return '#f59e0b';
  if (score <= 7) return '#3b82f6';
  return '#22c55e';
}

function scoreBg(score: number): string {
  if (score <= 3) return 'rgba(239, 68, 68, 0.08)';
  if (score <= 5) return 'rgba(245, 158, 11, 0.08)';
  if (score <= 7) return 'rgba(59, 130, 246, 0.08)';
  return 'rgba(34, 197, 94, 0.08)';
}

interface DimensionScore {
  score: number;
  label: string;
  justification?: string;
}

interface ScoreBreakdownProps {
  scores: {
    demandStrength?: DimensionScore;
    competitionDensity?: DimensionScore;
    willingnessToPay?: DimensionScore;
    marketTiming?: DimensionScore;
    accessibility?: DimensionScore;
  } | null;
  ideaId?: string;
}

const DIMENSION_CONFIG = [
  { key: 'demandStrength', label: 'Demand Strength' },
  { key: 'competitionDensity', label: 'Market Openness' },
  { key: 'willingnessToPay', label: 'Willingness to Pay' },
  { key: 'marketTiming', label: 'Market Timing' },
  { key: 'accessibility', label: 'Accessibility' },
] as const;

export function ScoreBreakdown({ scores, ideaId }: ScoreBreakdownProps) {
  if (!scores) {
    return (
      <div style={{
        padding: '32px 24px', textAlign: 'center',
        border: '1px solid var(--whisper)', borderRadius: 12,
        backgroundColor: 'var(--paper)', marginBottom: 24,
      }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>No validation data yet</div>
        <div style={{ fontSize: 12, color: 'var(--stone)', marginBottom: 12 }}>Run a market validation to see detailed scores</div>
        {ideaId && (
          <a href={`/chat/${ideaId}`} style={{
            padding: '6px 16px', borderRadius: 6, backgroundColor: 'var(--accent)',
            color: '#fff', fontSize: 12, fontWeight: 600, textDecoration: 'none',
          }}>
            Run Validation
          </a>
        )}
      </div>
    );
  }

  return (
    <div style={{ marginBottom: 24 }}>
      <h2 style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 16 }}>
        Score Breakdown
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {DIMENSION_CONFIG.map(({ key, label }) => {
          const dim = (scores as any)[key] as DimensionScore | undefined;
          if (!dim) return null;
          const pct = (dim.score / 10) * 100;

          return (
            <div key={key}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>{label}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{
                    fontSize: 11, fontWeight: 600, padding: '1px 6px', borderRadius: 4,
                    backgroundColor: scoreBg(dim.score), color: scoreColor(dim.score),
                  }}>
                    {dim.label}
                  </span>
                  <span style={{ fontSize: 16, fontWeight: 700, color: scoreColor(dim.score), fontVariantNumeric: 'tabular-nums' }}>
                    {dim.score}
                  </span>
                </div>
              </div>
              <div style={{ height: 6, borderRadius: 3, backgroundColor: 'var(--whisper)', marginBottom: 6 }}>
                <div style={{
                  height: '100%', borderRadius: 3, backgroundColor: scoreColor(dim.score),
                  width: `${pct}%`, transition: 'width 0.5s ease-out',
                }} />
              </div>
              {dim.justification && (
                <p style={{ fontSize: 12, color: 'var(--stone)', lineHeight: 1.5, margin: 0 }}>
                  {dim.justification}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
