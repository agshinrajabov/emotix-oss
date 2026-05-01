'use client';

import React from 'react';

interface PreviousValidationBadgeProps {
  score: number;
  label: string;
  date: string;
  reportId?: string;
}

/**
 * Compact badge showing previous market validation context.
 * Displayed above the current validation report card to indicate
 * this is a follow-up validation with score trend awareness.
 */
export function PreviousValidationBadge({ score, label, date }: PreviousValidationBadgeProps) {
  const formattedDate = new Date(date).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 12px',
        borderRadius: 8,
        backgroundColor: '#6366f110',
        border: '1px solid #6366f130',
        fontSize: 12,
        color: 'var(--stone)',
        marginBottom: 8,
      }}
    >
      <span style={{ fontWeight: 600, color: '#6366f1' }}>
        Previous validation: {score}/10 ({label})
      </span>
      <span style={{ opacity: 0.7 }}>{formattedDate}</span>
    </div>
  );
}
