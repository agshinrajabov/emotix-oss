'use client';

interface TrendPoint {
  date: string;
  score: number;
  name: string;
}

function scoreColor(score: number): string {
  if (score <= 3) return '#ef4444';
  if (score <= 5) return '#f59e0b';
  if (score <= 7) return '#3b82f6';
  return '#22c55e';
}

export function ScoreTrendChart({ data }: { data: TrendPoint[] }) {
  if (data.length === 0) return null;

  const sorted = [...data].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const padding = 40;
  const width = 320;
  const height = 120;
  const chartW = width - padding * 2;
  const chartH = height - padding;

  const minDate = new Date(sorted[0].date).getTime();
  const maxDate = new Date(sorted[sorted.length - 1].date).getTime();
  const dateRange = maxDate - minDate || 1;

  return (
    <div style={{ width: '100%', maxWidth: width }}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto' }}>
        {/* Y-axis labels */}
        {[0, 5, 10].map(v => (
          <g key={v}>
            <text x={padding - 6} y={padding + chartH - (v / 10) * chartH + 3} textAnchor="end" fontSize={9} fill="var(--stone)" opacity={0.5}>{v}</text>
            <line x1={padding} y1={padding + chartH - (v / 10) * chartH} x2={width - 10} y2={padding + chartH - (v / 10) * chartH} stroke="var(--whisper)" strokeWidth={0.5} />
          </g>
        ))}

        {/* Data dots */}
        {sorted.map((point, i) => {
          const x = padding + ((new Date(point.date).getTime() - minDate) / dateRange) * chartW;
          const y = padding + chartH - (point.score / 10) * chartH;
          return (
            <g key={i}>
              <circle cx={x} cy={y} r={5} fill={scoreColor(point.score)} opacity={0.9} />
              <title>{`${point.name}: ${point.score}/10`}</title>
            </g>
          );
        })}

        {/* Trend line */}
        {sorted.length > 1 && (
          <polyline
            points={sorted.map(p => {
              const x = padding + ((new Date(p.date).getTime() - minDate) / dateRange) * chartW;
              const y = padding + chartH - (p.score / 10) * chartH;
              return `${x},${y}`;
            }).join(' ')}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={1.5}
            opacity={0.3}
          />
        )}
      </svg>
    </div>
  );
}
