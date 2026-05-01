'use client';

import { ArrowUp, ArrowDown, Minus } from 'lucide-react';

interface WeekOverWeekTrendProps {
  change: number;       // percentage change
  direction: 'up' | 'down' | 'flat';
  label?: string;
}

export function WeekOverWeekTrend({ change, direction, label }: WeekOverWeekTrendProps) {
  const iconSize = 14;
  const absChange = Math.abs(change);

  const config = {
    up: {
      icon: <ArrowUp size={iconSize} />,
      color: 'var(--success)',
      prefix: '+',
    },
    down: {
      icon: <ArrowDown size={iconSize} />,
      color: 'var(--error)',
      prefix: '',
    },
    flat: {
      icon: <Minus size={iconSize} />,
      color: 'var(--stone)',
      prefix: '',
    },
  }[direction];

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 2,
        fontSize: 13,
        fontWeight: 500,
        color: config.color,
      }}
    >
      {config.icon}
      <span>
        {config.prefix}{absChange.toFixed(1)}%
      </span>
      {label && (
        <span style={{ color: 'var(--stone)', fontWeight: 400, marginLeft: 2 }}>
          {label}
        </span>
      )}
    </span>
  );
}
