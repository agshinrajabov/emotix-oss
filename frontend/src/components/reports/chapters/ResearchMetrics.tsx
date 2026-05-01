'use client';

import React from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts';
import { TaskDeliveryPackage } from '@/types/deliveryPackage';

interface ChartConfig {
  id: string;
  title: string;
  type: 'bar' | 'horizontalBar' | 'pie' | 'stat';
  data: Array<{ label: string; value: number; color?: string }>;
  total?: number;
}

interface ResearchMetricsData {
  charts: ChartConfig[];
  summaryStats: Array<{ label: string; value: number; color?: string }>;
}

interface ResearchMetricsProps {
  pkg: TaskDeliveryPackage;
}

const FALLBACK_COLORS = ['#6172f3', '#10b981', '#f59e0b', '#ef4444', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6'];

function StatCard({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div style={{
      padding: '16px 20px',
      backgroundColor: 'var(--paper)',
      border: '1px solid var(--whisper)',
      borderRadius: '10px',
      display: 'flex',
      flexDirection: 'column',
      gap: '4px',
      minWidth: '120px',
    }}>
      <span style={{
        fontSize: '24px',
        fontWeight: 700,
        color: color || 'var(--accent)',
        lineHeight: 1.2,
      }}>
        {value}
      </span>
      <span style={{
        fontSize: '12px',
        fontWeight: 500,
        color: 'var(--stone)',
        textTransform: 'uppercase',
        letterSpacing: '0.02em',
      }}>
        {label}
      </span>
    </div>
  );
}

function ChartCard({ chart }: { chart: ChartConfig }) {
  const { title, type, data } = chart;

  if (!data || data.length === 0) return null;

  return (
    <div style={{
      backgroundColor: 'var(--paper)',
      border: '1px solid var(--whisper)',
      borderRadius: '12px',
      padding: '20px',
      overflow: 'hidden',
    }}>
      <h3 style={{
        fontSize: '14px',
        fontWeight: 600,
        color: 'var(--ink)',
        margin: '0 0 16px 0',
      }}>
        {title}
      </h3>

      {(type === 'bar' || type === 'horizontalBar') && (
        <ResponsiveContainer width="100%" height={Math.max(200, data.length * 36)}>
          <BarChart
            data={data.map(d => ({ name: d.label, value: d.value }))}
            layout={type === 'horizontalBar' ? 'vertical' : 'horizontal'}
            margin={{ top: 5, right: 20, left: type === 'horizontalBar' ? 80 : 0, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--whisper)" />
            {type === 'horizontalBar' ? (
              <>
                <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--stone)' }} />
                <YAxis dataKey="name" type="category" width={80} tick={{ fontSize: 11, fill: 'var(--stone)' }} />
              </>
            ) : (
              <>
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--stone)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--stone)' }} />
              </>
            )}
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--paper)',
                border: '1px solid var(--whisper)',
                borderRadius: '8px',
                fontSize: '12px',
              }}
            />
            <Bar dataKey="value" radius={[4, 4, 0, 0]}>
              {data.map((entry, index) => (
                <Cell key={index} fill={entry.color || FALLBACK_COLORS[index % FALLBACK_COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}

      {type === 'pie' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <ResponsiveContainer width="50%" height={200}>
            <PieChart>
              <Pie
                data={data.map(d => ({ name: d.label, value: d.value }))}
                cx="50%"
                cy="50%"
                innerRadius={40}
                outerRadius={80}
                paddingAngle={2}
                dataKey="value"
              >
                {data.map((entry, index) => (
                  <Cell key={index} fill={entry.color || FALLBACK_COLORS[index % FALLBACK_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--paper)',
                  border: '1px solid var(--whisper)',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
            {data.map((entry, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{
                  width: '10px',
                  height: '10px',
                  borderRadius: '2px',
                  backgroundColor: entry.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
                  flexShrink: 0,
                }} />
                <span style={{ fontSize: '12px', color: 'var(--stone)', flex: 1 }}>{entry.label}</span>
                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink)' }}>{entry.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ResearchMetrics({ pkg }: ResearchMetricsProps) {
  const metrics = pkg.customSections?.researchMetrics as ResearchMetricsData | undefined;

  if (!metrics || (!metrics.charts?.length && !metrics.summaryStats?.length)) {
    return null;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Summary Stat Cards */}
      {metrics.summaryStats && metrics.summaryStats.length > 0 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.min(metrics.summaryStats.length, 4)}, 1fr)`,
          gap: '12px',
        }}>
          {metrics.summaryStats.map((stat, idx) => (
            <StatCard key={idx} label={stat.label} value={stat.value} color={stat.color} />
          ))}
        </div>
      )}

      {/* Charts Grid */}
      {metrics.charts && metrics.charts.length > 0 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: metrics.charts.length === 1 ? '1fr' : 'repeat(auto-fill, minmax(380px, 1fr))',
          gap: '16px',
        }}>
          {metrics.charts.map((chart) => (
            <ChartCard key={chart.id} chart={chart} />
          ))}
        </div>
      )}
    </div>
  );
}
