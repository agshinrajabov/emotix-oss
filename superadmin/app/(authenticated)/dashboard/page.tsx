'use client';

import { useQuery } from '@tanstack/react-query';
import { superadminApi } from '@/lib/api/superadmin';
import { formatCurrency, formatNumber, formatPercentage } from '@/lib/utils/format';
import {
  Users,
  Briefcase,
  CheckSquare,
  Bot,
  DollarSign,
  TrendingUp,
  Activity,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatsCard, PageHeader, AlertBanner, LoadingState } from '@/components/shared';
import Link from 'next/link';

export default function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => superadminApi.getDashboard(),
    refetchInterval: 30000,
  });

  if (isLoading) return <LoadingState variant="full-page" message="Loading dashboard..." />;

  if (error || !data) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <AlertBanner variant="error" title="Error Loading Dashboard">
          Failed to fetch dashboard data. Please try again.
        </AlertBanner>
      </div>
    );
  }

  const {
    overview = {} as any,
    costAnalytics = {} as any,
    userMetrics = {} as any,
    revenueVsCost = {} as any,
    systemHealth = {} as any,
  } = data || {};

  return (
    <div>
      <PageHeader
        title="Dashboard Overview"
        description="Monitor platform health, credits, and user activity"
      />

      {/* System Health Alert */}
      {(systemHealth?.databaseStatus !== 'healthy' ||
        systemHealth?.redisStatus !== 'healthy' ||
        systemHealth?.queueStatus !== 'healthy') && (
        <div className="mb-6">
          <AlertBanner variant="warning" title="System Health Warning">
            <div className="space-y-1 mt-1">
              {systemHealth?.databaseStatus !== 'healthy' && (
                <p>Database: {systemHealth?.databaseStatus}</p>
              )}
              {systemHealth?.redisStatus !== 'healthy' && (
                <p>Redis: {systemHealth?.redisStatus}</p>
              )}
              {systemHealth?.queueStatus !== 'healthy' && (
                <p>Queue: {systemHealth?.queueStatus}</p>
              )}
            </div>
          </AlertBanner>
        </div>
      )}

      {/* Key Metrics Grid */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard
          title="Total Users"
          value={formatNumber(overview?.totalUsers || 0)}
          subtitle={`${formatNumber(overview?.activeUsers || 0)} active`}
          icon={Users}
          variant="accent"
        />
        <StatsCard
          title="Total Projects"
          value={formatNumber(overview?.totalProjects || 0)}
          subtitle={`${formatNumber(overview?.totalWorkspaces || 0)} workspaces`}
          icon={Briefcase}
          variant="success"
        />
        <StatsCard
          title="Total Tasks"
          value={formatNumber(overview?.totalTasks || 0)}
          subtitle={`${formatNumber(overview?.totalAgents || 0)} agents`}
          icon={CheckSquare}
          variant="default"
        />
        <StatsCard
          title="Platform Cost"
          value={formatCurrency(costAnalytics?.totalCostUSD || 0)}
          subtitle={`${formatCurrency(costAnalytics?.avgCostPerUser || 0)}/user`}
          icon={DollarSign}
          variant="warning"
        />
      </div>

      {/* Revenue vs Costs */}
      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="border-whisper">
          <CardContent className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-medium text-stone">Total Revenue</span>
              <TrendingUp size={18} className="text-success" />
            </div>
            <p className="text-2xl font-bold text-ink">
              {formatCurrency(revenueVsCost?.totalRevenue || 0)}
            </p>
            <p className="mt-1 text-xs text-stone">Monthly recurring revenue</p>
          </CardContent>
        </Card>

        <Card className="border-whisper">
          <CardContent className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-medium text-stone">Total Costs</span>
              <DollarSign size={18} className="text-error" />
            </div>
            <p className="text-2xl font-bold text-ink">
              {formatCurrency(revenueVsCost?.totalCosts || 0)}
            </p>
            <p className="mt-1 text-xs text-stone">AI API usage</p>
          </CardContent>
        </Card>

        <Card className="border-whisper">
          <CardContent className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-medium text-stone">Profit Margin</span>
              <Activity size={18} className="text-accent-primary" />
            </div>
            <p className="text-2xl font-bold text-ink">
              {formatPercentage(revenueVsCost?.profitMargin || 0)}
            </p>
            <p className="mt-1 text-xs text-stone">
              {formatCurrency(revenueVsCost?.grossProfit || 0)} gross profit
            </p>
          </CardContent>
        </Card>
      </div>

      {/* User Activity */}
      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="border-whisper">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-ink">User Activity</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 space-y-3">
            <StatRow label="New Users Today" value={formatNumber(overview?.newUsersToday || 0)} />
            <StatRow label="New Users This Week" value={formatNumber(overview?.newUsersThisWeek || 0)} />
            <StatRow label="New Users This Month" value={formatNumber(overview?.newUsersThisMonth || 0)} />
            <StatRow label="Active Users Today" value={formatNumber(overview?.activeUsersToday || 0)} />
          </CardContent>
        </Card>

        <Card className="border-whisper">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-ink">Average Per User</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 space-y-3">
            <StatRow label="Projects" value={String(userMetrics?.avgProjectsPerUser || '0.0')} />
            <StatRow label="Tasks" value={String(userMetrics?.avgTasksPerUser || '0.0')} />
            <StatRow label="Tokens" value={formatNumber(userMetrics?.avgTokensPerUser || 0)} />
            <StatRow label="Cost" value={formatCurrency(costAnalytics?.avgCostPerUser || 0)} />
          </CardContent>
        </Card>
      </div>

      {/* Quick Links */}
      <Card className="border-accent-border bg-accent-dim/30">
        <CardContent className="p-5">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h3 className="text-lg font-bold text-ink">Contexts</h3>
              <p className="text-sm text-stone">Monitor and inspect all user chat contexts</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link href="/sessions">View Contexts</Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-whisper pb-2.5 last:border-0 last:pb-0">
      <span className="text-sm text-stone">{label}</span>
      <span className="text-sm font-semibold text-ink">{value}</span>
    </div>
  );
}
