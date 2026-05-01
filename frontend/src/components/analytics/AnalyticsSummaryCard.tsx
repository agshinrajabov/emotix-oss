'use client';

import { Users, UserCheck, Target, TrendingUp } from 'lucide-react';
import { WeekOverWeekTrend } from './WeekOverWeekTrend';
import type { AnalyticsSummary } from '@/lib/api/landingPageAnalytics';

interface AnalyticsSummaryCardProps {
  data: AnalyticsSummary;
}

export function AnalyticsSummaryCard({ data }: AnalyticsSummaryCardProps) {
  const stats = [
    {
      icon: <Users size={16} />,
      label: 'Visitors',
      value: data.totalVisitors.toLocaleString(),
    },
    {
      icon: <UserCheck size={16} />,
      label: 'Unique',
      value: data.uniqueVisitors.toLocaleString(),
    },
    {
      icon: <Target size={16} />,
      label: 'Signups',
      value: data.totalSignups.toLocaleString(),
    },
    {
      icon: <TrendingUp size={16} />,
      label: 'Conversion',
      value: `${data.conversionRate}%`,
    },
  ];

  return (
    <div
      style={{
        background: 'var(--paper)',
        border: '1px solid var(--whisper)',
        borderRadius: 12,
        padding: '16px 20px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 12,
        }}
      >
        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>
          Landing Page Analytics
        </span>
        <WeekOverWeekTrend
          change={data.trend.visitorsChange}
          direction={data.trend.direction}
          label="vs prev"
        />
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 12,
        }}
      >
        {stats.map((stat) => (
          <div key={stat.label} style={{ textAlign: 'center' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                color: 'var(--stone)',
                fontSize: 12,
                marginBottom: 4,
              }}
            >
              {stat.icon}
              {stat.label}
            </div>
            <div
              style={{
                fontSize: 20,
                fontWeight: 700,
                color: 'var(--ink)',
              }}
            >
              {stat.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
