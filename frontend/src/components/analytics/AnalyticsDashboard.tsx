'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Users,
  UserCheck,
  Target,
  TrendingUp,
  Globe,
  Monitor,
  Smartphone,
  Tablet,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useDeploymentAnalytics } from '@/lib/hooks/useAnalytics';
import { WeekOverWeekTrend } from './WeekOverWeekTrend';

interface AnalyticsDashboardProps {
  deploymentId: string;
}

const PERIODS = [
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
  { value: '90d', label: '90 Days' },
] as const;

export function AnalyticsDashboard({ deploymentId }: AnalyticsDashboardProps) {
  const [period, setPeriod] = useState<string>('7d');
  const { data, isLoading, error } = useDeploymentAnalytics(deploymentId, period);

  if (isLoading) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--stone)' }}>
        Loading analytics...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--error)' }}>
        Failed to load analytics
      </div>
    );
  }

  const totalDevices = data.deviceBreakdown.desktop + data.deviceBreakdown.mobile + data.deviceBreakdown.tablet;
  const devicePct = (val: number) => totalDevices > 0 ? Math.round((val / totalDevices) * 100) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
    >
      {/* Period Selector */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
        {PERIODS.map((p) => (
          <button
            key={p.value}
            onClick={() => setPeriod(p.value)}
            style={{
              padding: '6px 14px',
              fontSize: 13,
              fontWeight: period === p.value ? 600 : 400,
              color: period === p.value ? 'var(--paper)' : 'var(--stone)',
              background: period === p.value ? 'var(--accent)' : 'transparent',
              border: `1px solid ${period === p.value ? 'var(--accent)' : 'var(--whisper)'}`,
              borderRadius: 6,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Stats Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
        <StatCard
          icon={<Users size={18} />}
          label="Total Visitors"
          value={data.totalVisitors.toLocaleString()}
          trend={
            <WeekOverWeekTrend
              change={data.trend.visitorsChange}
              direction={data.trend.direction}
            />
          }
        />
        <StatCard
          icon={<UserCheck size={18} />}
          label="Unique Visitors"
          value={data.uniqueVisitors.toLocaleString()}
        />
        <StatCard
          icon={<Target size={18} />}
          label="Signups"
          value={data.totalSignups.toLocaleString()}
          trend={
            <WeekOverWeekTrend
              change={data.trend.signupsChange}
              direction={data.trend.signupsChange > 2 ? 'up' : data.trend.signupsChange < -2 ? 'down' : 'flat'}
            />
          }
        />
        <StatCard
          icon={<TrendingUp size={18} />}
          label="Conversion Rate"
          value={`${data.conversionRate}%`}
        />
      </div>

      {/* Daily Chart */}
      <div
        style={{
          background: 'var(--paper)',
          border: '1px solid var(--whisper)',
          borderRadius: 12,
          padding: 20,
        }}
      >
        <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)', margin: '0 0 16px 0' }}>
          Daily Visitors & Signups
        </h3>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data.dailyStats} barCategoryGap="20%">
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--whisper)" />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: 'var(--stone)' }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(val) => {
                const d = new Date(val);
                return `${d.getMonth() + 1}/${d.getDate()}`;
              }}
            />
            <YAxis tick={{ fontSize: 11, fill: 'var(--stone)' }} axisLine={false} tickLine={false} />
            <Tooltip
              contentStyle={{
                borderRadius: 8,
                border: '1px solid var(--whisper)',
                boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                fontSize: 13,
              }}
            />
            <Bar dataKey="visitors" fill="var(--accent)" radius={[4, 4, 0, 0]} name="Visitors" />
            <Bar dataKey="signups" fill="var(--success)" radius={[4, 4, 0, 0]} name="Signups" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Bottom Row: Referral Sources + Device Breakdown */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {/* Referral Sources */}
        <div
          style={{
            background: 'var(--paper)',
            border: '1px solid var(--whisper)',
            borderRadius: 12,
            padding: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
            <Globe size={16} style={{ color: 'var(--stone)' }} />
            <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
              Top Referral Sources
            </h3>
          </div>
          {data.topReferralSources.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--stone)' }}>No referral data yet</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.topReferralSources.slice(0, 8).map((source) => (
                <div
                  key={source.source}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '6px 0',
                    borderBottom: '1px solid var(--whisper)',
                  }}
                >
                  <span style={{ fontSize: 13, color: 'var(--ink)' }}>{source.source}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
                    {source.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Device Breakdown */}
        <div
          style={{
            background: 'var(--paper)',
            border: '1px solid var(--whisper)',
            borderRadius: 12,
            padding: 20,
          }}
        >
          <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', margin: '0 0 16px 0' }}>
            Device Breakdown
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <DeviceRow
              icon={<Monitor size={16} />}
              label="Desktop"
              value={data.deviceBreakdown.desktop}
              pct={devicePct(data.deviceBreakdown.desktop)}
              color="var(--accent)"
            />
            <DeviceRow
              icon={<Smartphone size={16} />}
              label="Mobile"
              value={data.deviceBreakdown.mobile}
              pct={devicePct(data.deviceBreakdown.mobile)}
              color="var(--success)"
            />
            <DeviceRow
              icon={<Tablet size={16} />}
              label="Tablet"
              value={data.deviceBreakdown.tablet}
              pct={devicePct(data.deviceBreakdown.tablet)}
              color="var(--warning)"
            />
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ---------- Sub-components ----------

function StatCard({
  icon,
  label,
  value,
  trend,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  trend?: React.ReactNode;
}) {
  return (
    <div
      style={{
        background: 'var(--paper)',
        border: '1px solid var(--whisper)',
        borderRadius: 12,
        padding: '16px 20px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--stone)', marginBottom: 8 }}>
        {icon}
        <span style={{ fontSize: 12 }}>{label}</span>
      </div>
      <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--ink)', marginBottom: trend ? 4 : 0 }}>
        {value}
      </div>
      {trend}
    </div>
  );
}

function DeviceRow({
  icon,
  label,
  value,
  pct,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  pct: number;
  color: string;
}) {
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--stone)', fontSize: 13 }}>
          {icon}
          {label}
        </div>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
          {value.toLocaleString()} ({pct}%)
        </span>
      </div>
      <div style={{ width: '100%', height: 6, background: 'var(--whisper)', borderRadius: 3 }}>
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            background: color,
            borderRadius: 3,
            transition: 'width 0.3s ease',
          }}
        />
      </div>
    </div>
  );
}
