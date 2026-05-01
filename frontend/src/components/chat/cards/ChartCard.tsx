'use client';

import React from 'react';
import { ResultCardShell } from './ResultCardShell';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import type { ChartCardData } from '@/types/chat';

interface ChartCardProps {
  messageId: string;
  sessionId: string;
  data: ChartCardData & { agentName: string; agentRole: string };
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

const CHART_COLORS = [
  '#6172f3',
  '#22c55e',
  '#f59e0b',
  '#ef4444',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#0891b2',
];

function ChartCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: ChartCardProps) {
  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName}
      agentRole={data.agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="data_chart"
      status={status}
      editable={false}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      <ChartCardBody data={data} />
    </ResultCardShell>
  );
}

function ChartCardBody({ data }: { data: ChartCardData }) {
  const chartData = Array.isArray(data.data) ? data.data : [];
  const findings = Array.isArray(data.findings) ? data.findings : [];

  const tooltipStyle = {
    backgroundColor: 'var(--paper)',
    border: '1px solid var(--whisper)',
    borderRadius: 8,
    fontSize: 12,
    color: 'var(--ink)',
  };

  return (
    <>
      {/* Title */}
      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', marginBottom: 12 }}>
        {data.title}
      </div>

      {/* Chart */}
      <div
        style={{
          width: '100%',
          height: 250,
          marginBottom: 12,
        }}
      >
        <ResponsiveContainer width="100%" height="100%">
          {data.chartType === 'bar' ? (
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--whisper)" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: 'var(--stone)' }}
                axisLine={{ stroke: 'var(--whisper)' }}
                tickLine={false}
                label={data.xAxisLabel ? { value: data.xAxisLabel, position: 'insideBottom', offset: -5, fontSize: 11, fill: 'var(--stone)' } : undefined}
              />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--stone)' }}
                axisLine={{ stroke: 'var(--whisper)' }}
                tickLine={false}
                label={data.yAxisLabel ? { value: data.yAxisLabel, angle: -90, position: 'insideLeft', fontSize: 11, fill: 'var(--stone)' } : undefined}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                {chartData.map((_, index) => (
                  <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          ) : data.chartType === 'line' ? (
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--whisper)" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: 'var(--stone)' }}
                axisLine={{ stroke: 'var(--whisper)' }}
                tickLine={false}
                label={data.xAxisLabel ? { value: data.xAxisLabel, position: 'insideBottom', offset: -5, fontSize: 11, fill: 'var(--stone)' } : undefined}
              />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--stone)' }}
                axisLine={{ stroke: 'var(--whisper)' }}
                tickLine={false}
                label={data.yAxisLabel ? { value: data.yAxisLabel, angle: -90, position: 'insideLeft', fontSize: 11, fill: 'var(--stone)' } : undefined}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Line
                type="monotone"
                dataKey="value"
                stroke="#6172f3"
                strokeWidth={2}
                dot={{ fill: '#6172f3', r: 4 }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          ) : data.chartType === 'pie' ? (
            <PieChart>
              <Pie
                data={chartData}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                outerRadius={90}
                innerRadius={40}
                paddingAngle={2}
                label={({ label, percent }: any) => `${label} (${(percent * 100).toFixed(0)}%)`}
                labelLine={{ stroke: 'var(--stone)', strokeWidth: 1 }}
              >
                {chartData.map((_, index) => (
                  <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
            </PieChart>
          ) : (
            /* scatter — fallback to bar if scatter is requested since recharts scatter needs different data shape */
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--whisper)" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: 'var(--stone)' }}
                axisLine={{ stroke: 'var(--whisper)' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--stone)' }}
                axisLine={{ stroke: 'var(--whisper)' }}
                tickLine={false}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                {chartData.map((_, index) => (
                  <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Data Sources */}
      {chartData.some((d: any) => d.source) && (
        <div style={{ marginBottom: 8 }}>
          <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--stone)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
            Data Sources
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {chartData.filter((d: any) => d.source).map((d: any, idx: number) => (
              <span key={idx} style={{ fontSize: 10, color: 'var(--stone)', backgroundColor: 'var(--whisper)', borderRadius: 4, padding: '2px 6px' }}>
                {d.label}: {d.source}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Findings */}
      {findings.length > 0 && (
        <div
          style={{
            padding: '10px 14px',
            backgroundColor: 'rgba(97, 114, 243, 0.06)',
            borderRadius: 8,
            border: '1px solid rgba(97, 114, 243, 0.15)',
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
            Key Findings
          </div>
          {findings.map((finding, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 6,
                marginBottom: 4,
              }}
            >
              <div style={{ width: 4, height: 4, borderRadius: '50%', backgroundColor: 'var(--accent)', flexShrink: 0, marginTop: 5 }} />
              <span style={{ fontSize: 12, color: 'var(--ink)', lineHeight: 1.4 }}>{finding}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export const ChartCard = React.memo(ChartCardInner);
