'use client';

import {
  Hash,
  DollarSign,
  Megaphone,
  TicketCheck,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import type { PromoAnalyticsDetailed } from '@/lib/api/promos';
import {
  StatsCard,
  ChartWrapper,
  CHART_COLORS,
} from '@/components/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

// =============================================================================
// Types
// =============================================================================

interface PromoAnalyticsProps {
  data: PromoAnalyticsDetailed;
}

// =============================================================================
// Helpers
// =============================================================================

function formatCurrency(value: number): string {
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateLabel(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// =============================================================================
// Custom Tooltip
// =============================================================================

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-whisper bg-paper px-3 py-2 shadow-soft">
      <p className="text-xs font-medium text-ink">{formatDateLabel(label)}</p>
      <p className="text-xs text-stone">
        Redemptions:{' '}
        <span className="font-semibold text-accent-primary">
          {payload[0]?.value}
        </span>
      </p>
      {payload[1] && (
        <p className="text-xs text-stone">
          Discount:{' '}
          <span className="font-semibold text-success">
            {formatCurrency(payload[1]?.value)}
          </span>
        </p>
      )}
    </div>
  );
}

// =============================================================================
// Component
// =============================================================================

export function PromoAnalytics({ data }: PromoAnalyticsProps) {
  const { summary, byChannel, byDay } = data;

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatsCard
          title="Total Redemptions"
          value={summary.totalRedemptions.toLocaleString()}
          icon={Hash}
          variant="accent"
        />
        <StatsCard
          title="Total Discount Given"
          value={formatCurrency(summary.totalDiscountGiven)}
          icon={DollarSign}
          variant="warning"
        />
        <StatsCard
          title="Top Channel"
          value={summary.topChannel || '-'}
          icon={Megaphone}
          variant="default"
        />
        <StatsCard
          title="Active Codes"
          value={summary.activeCodesCount}
          icon={TicketCheck}
          variant="success"
        />
      </div>

      {/* Redemptions Over Time */}
      {byDay.length > 0 && (
        <ChartWrapper
          title="Redemptions Over Time"
          subtitle="Daily redemption volume and discount amount"
          height={320}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={byDay}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="var(--whisper)"
                vertical={false}
              />
              <XAxis
                dataKey="date"
                tickFormatter={formatDateLabel}
                tick={{ fontSize: 12, fill: 'var(--stone)' }}
                axisLine={{ stroke: 'var(--whisper)' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 12, fill: 'var(--stone)' }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<ChartTooltip />} />
              <Line
                type="monotone"
                dataKey="redemptions"
                stroke={CHART_COLORS.accent}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: CHART_COLORS.accent }}
              />
              <Line
                type="monotone"
                dataKey="discountGiven"
                stroke={CHART_COLORS.success}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: CHART_COLORS.success }}
                yAxisId={0}
                hide
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartWrapper>
      )}

      {/* Channel Breakdown Table */}
      {byChannel.length > 0 && (
        <Card className="border-whisper">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-ink">
              Channel Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-whisper">
                    <th className="py-2.5 pr-4 text-left font-medium text-stone">
                      Channel
                    </th>
                    <th className="py-2.5 pr-4 text-right font-medium text-stone">
                      Redemptions
                    </th>
                    <th className="py-2.5 text-right font-medium text-stone">
                      Discount Given
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {byChannel
                    .sort((a, b) => b.redemptions - a.redemptions)
                    .map((row) => (
                      <tr
                        key={row.channel}
                        className="border-b border-whisper last:border-0"
                      >
                        <td className="py-2.5 pr-4">
                          <span className="inline-flex items-center rounded-full bg-accent-dim px-2.5 py-0.5 text-xs font-medium text-accent-primary">
                            {row.channel}
                          </span>
                        </td>
                        <td className="py-2.5 pr-4 text-right font-medium text-ink">
                          {row.redemptions.toLocaleString()}
                        </td>
                        <td className="py-2.5 text-right text-ink">
                          {formatCurrency(row.discountGiven)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
