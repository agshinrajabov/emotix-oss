'use client';

import { Clock, AlertCircle } from 'lucide-react';

interface RefreshStatusProps {
  lastRefreshDate: string | null;
  isDue: boolean;
  daysSinceRefresh: number | null;
}

export function RefreshStatus({ lastRefreshDate, isDue, daysSinceRefresh }: RefreshStatusProps) {
  if (!lastRefreshDate) return null;

  const formattedDate = new Date(lastRefreshDate).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '8px 12px',
        background: isDue ? 'var(--warning-bg, #fef3c7)' : 'var(--paper)',
        border: `1px solid ${isDue ? 'var(--warning)' : 'var(--whisper)'}`,
        borderRadius: '6px',
        fontSize: '12px',
      }}
    >
      {isDue ? (
        <>
          <AlertCircle size={14} style={{ color: 'var(--warning)' }} />
          <span style={{ color: 'var(--ink)' }}>
            Research may be outdated ({daysSinceRefresh}d). A quarterly refresh is scheduled.
          </span>
        </>
      ) : (
        <>
          <Clock size={14} style={{ color: 'var(--stone)' }} />
          <span style={{ color: 'var(--stone)' }}>Last refreshed: {formattedDate}</span>
        </>
      )}
    </div>
  );
}
