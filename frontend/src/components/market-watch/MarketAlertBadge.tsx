'use client';

import React from 'react';

interface MarketAlertBadgeProps {
  /** Number of unread alerts */
  count: number;
  /** Optional click handler */
  onClick?: () => void;
}

/**
 * MarketAlertBadge
 *
 * A compact count badge that shows the number of unread Market Watch alerts.
 * Renders nothing when count is 0. Pulses when count exceeds a threshold.
 */
export function MarketAlertBadge({ count, onClick }: MarketAlertBadgeProps) {
  if (count <= 0) return null;

  const isUrgent = count >= 5;
  const displayCount = count > 99 ? '99+' : String(count);

  return (
    <button
      onClick={onClick}
      aria-label={`${count} unread market alert${count > 1 ? 's' : ''}`}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '4px 10px',
        borderRadius: 20,
        border: '1px solid var(--whisper)',
        background: 'transparent',
        cursor: 'pointer',
        transition: 'background 0.15s ease',
      }}
    >
      {/* Bell icon */}
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="var(--stone)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>

      {/* Count badge */}
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: 18,
          height: 18,
          padding: '0 5px',
          borderRadius: 9,
          backgroundColor: isUrgent ? '#ef4444' : 'var(--accent)',
          color: '#ffffff',
          fontSize: 10,
          fontWeight: 700,
          lineHeight: 1,
          animation: isUrgent ? 'market-alert-pulse 2s ease-in-out infinite' : undefined,
        }}
      >
        {displayCount}
      </span>

      <style>{`
        @keyframes market-alert-pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.15); }
        }
      `}</style>
    </button>
  );
}
