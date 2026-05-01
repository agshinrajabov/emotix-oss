'use client';

import { useQuery } from '@tanstack/react-query';
import { superadminApi } from '@/lib/api/superadmin';
import { formatCurrency, formatNumber } from '@/lib/utils/format';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
} from 'recharts';
import {
  DollarSign,
  TrendingUp,
  Coins,
  Zap,
  Users,
  Settings,
  BarChart3,
  History,
  Save,
  Calculator,
  ShoppingCart,
  RefreshCw,
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { api } from '@/lib/api/client';

// Shared components
import { PageHeader } from '@/components/shared/PageHeader';
import { StatsCard } from '@/components/shared/StatsCard';
import { TabBar } from '@/components/shared/TabBar';
import { DataTable, Column } from '@/components/shared/DataTable';
import { ChartWrapper, CHART_COLORS } from '@/components/shared/ChartWrapper';
import { LoadingState } from '@/components/shared/LoadingState';
import { StatusBadge } from '@/components/shared/StatusBadge';

// UI components
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';

// Format tokens with K/M suffix
const formatTokens = (tokens: number) => {
  if (tokens >= 1000000) return `${(tokens / 1000000).toFixed(1)}M`;
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(1)}K`;
  return tokens.toString();
};

// Types
interface CreditConfig {
  baseCostPerCredit: number;
  marginMultiplier: number;
  subscriptionCredits: { free: number; pro: number; team: number; enterprise: number };
  creditPackages: { id: string; credits: number; priceUsd: number; bonusPercent: number; popular?: boolean }[];
  welcomeBonus: number;
  subscriptionDiscounts: { free: number; pro: number; team: number; enterprise: number };
  autopilotCredits: { minBalanceToRun: number; creditsPerCycle: number; maxCyclesPerDay: number; pauseOnLowBalance: boolean; warningThreshold: number };
  taskCreditCosts: Record<string, number>;
  rolloverConfig: { enabled: boolean; maxRolloverPercent: number; rolloverExpireDays: number };
}

const defaultConfig: CreditConfig = {
  baseCostPerCredit: 0.07,
  marginMultiplier: 1.5,
  subscriptionCredits: { free: 50, pro: 500, team: 2000, enterprise: 10000 },
  creditPackages: [
    { id: 'starter', credits: 50, priceUsd: 5, bonusPercent: 0 },
    { id: 'standard', credits: 110, priceUsd: 10, bonusPercent: 10, popular: true },
    { id: 'pro', credits: 300, priceUsd: 25, bonusPercent: 20 },
    { id: 'business', credits: 700, priceUsd: 50, bonusPercent: 40 },
  ],
  welcomeBonus: 15,
  subscriptionDiscounts: { free: 0, pro: 10, team: 20, enterprise: 30 },
  autopilotCredits: { minBalanceToRun: 5, creditsPerCycle: 2, maxCyclesPerDay: 12, pauseOnLowBalance: true, warningThreshold: 20 },
  taskCreditCosts: { interview: 10, survey: 6, competitorAnalysis: 8, journeyMap: 5, persona: 4, wireframe: 6, chatMessage: 0.2 },
  rolloverConfig: { enabled: true, maxRolloverPercent: 50, rolloverExpireDays: 0 },
};

export default function UnifiedCreditsPage() {
  const [activeTab, setActiveTab] = useState<string>('analytics');
  const [days, setDays] = useState(30);
  const [config, setConfig] = useState<CreditConfig>(defaultConfig);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Analytics queries
  const { data: platformCosts, isLoading: loadingCosts } = useQuery({
    queryKey: ['platform-costs', days],
    queryFn: () => superadminApi.getPlatformCosts(days),
    refetchInterval: 60000,
  });

  const { data: weightAnalytics } = useQuery({
    queryKey: ['weight-analytics', days],
    queryFn: () => superadminApi.getTaskWeightAnalytics(days),
    enabled: activeTab === 'analytics',
  });

  const { data: creditStats } = useQuery({
    queryKey: ['credit-stats', days],
    queryFn: async () => {
      const response = await api.get('/superadmin/stats/credits', { params: { days } });
      return response.data;
    },
  });

  // Settings queries
  useEffect(() => {
    if (activeTab === 'settings') {
      loadConfig();
    }
  }, [activeTab]);

  const loadConfig = async () => {
    try {
      const response = await api.get('/superadmin/settings/credits');
      if (response.data) {
        setConfig({ ...defaultConfig, ...response.data });
      }
    } catch (error) {
      console.error('Failed to load credit config:', error);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await api.put('/superadmin/settings/credits', config);
      setMessage({ type: 'success', text: 'Settings saved successfully!' });
      setTimeout(() => setMessage(null), 3000);
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to save settings' });
    } finally {
      setSaving(false);
    }
  };

  if (loadingCosts) {
    return <LoadingState variant="full-page" message="Loading credits data..." />;
  }

  const tabs = [
    {
      value: 'analytics',
      label: 'Analytics',
      content: <AnalyticsTab platformCosts={platformCosts} weightAnalytics={weightAnalytics} />,
    },
    {
      value: 'settings',
      label: 'Settings',
      content: <SettingsTab config={config} setConfig={setConfig} />,
    },
    {
      value: 'transactions',
      label: 'Transactions',
      content: <TransactionsTab />,
    },
  ];

  return (
    <div className="p-8 space-y-6">
      {/* Header */}
      <PageHeader
        title="Credits"
        description="Monitor usage, configure pricing, and view transactions"
        actions={
          <>
            {activeTab === 'analytics' && (
              <select
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="rounded-lg border border-whisper bg-paper px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent-primary"
              >
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
                <option value={90}>Last 90 days</option>
              </select>
            )}
            {activeTab === 'settings' && (
              <Button
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 mr-2" />
                    Save
                  </>
                )}
              </Button>
            )}
          </>
        }
      />

      {/* Overview Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatsCard
          title="Total Credits Used"
          value={(creditStats?.totalCreditsUsed || 0).toFixed(2)}
          icon={Coins}
          variant="success"
          subtitle={`${days} days`}
        />
        <StatsCard
          title="Total Tokens"
          value={formatTokens(platformCosts?.totalTokens || 0)}
          icon={Zap}
          variant="warning"
          subtitle={`API cost: ${formatCurrency(platformCosts?.totalCost || 0)}`}
        />
        <StatsCard
          title="Est. Revenue"
          value={`$${(creditStats?.revenueFromCredits || 0).toFixed(2)}`}
          icon={TrendingUp}
          variant="accent"
          subtitle={`${(creditStats?.profitMargin || 0).toFixed(1)}% margin`}
        />
        <StatsCard
          title="Avg per Day"
          value={(creditStats?.averagePerDay || 0).toFixed(1)}
          icon={Users}
          subtitle="credits / day"
        />
      </div>

      {/* Message */}
      {message && (
        <Card className={message.type === 'success' ? 'border-success-border bg-success-bg' : 'border-error-border bg-error-bg'}>
          <CardContent className="p-3 flex items-center gap-2">
            <span className={message.type === 'success' ? 'text-success' : 'text-error'}>
              {message.text}
            </span>
          </CardContent>
        </Card>
      )}

      {/* Tabs */}
      <TabBar
        tabs={tabs}
        value={activeTab}
        onValueChange={setActiveTab}
      />
    </div>
  );
}

// Analytics Tab
function AnalyticsTab({ platformCosts, weightAnalytics }: { platformCosts: any; weightAnalytics: any }) {
  const serviceData = platformCosts?.byService
    ? Object.entries(platformCosts.byService).map(([name, data]: [string, any]) => ({
      name: name.replace('_', ' ').toUpperCase(),
      cost: parseFloat((data?.cost || 0).toFixed(2)),
      tokens: data?.tokens || 0,
    }))
    : [];

  return (
    <div className="space-y-6">
      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartWrapper title="Cost by Service (USD)">
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={serviceData}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.whisper} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: CHART_COLORS.stone }} />
              <YAxis tick={{ fontSize: 11, fill: CHART_COLORS.stone }} />
              <Tooltip
                formatter={(value: number) => formatCurrency(value)}
                contentStyle={{ backgroundColor: 'var(--paper)', borderColor: 'var(--whisper)' }}
              />
              <Bar dataKey="cost" fill={CHART_COLORS.accent} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartWrapper>

        <ChartWrapper title="Cost Distribution (USD)">
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie
                data={serviceData}
                dataKey="cost"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={80}
                label={(entry: any) => `${entry.name}: ${formatCurrency(entry.cost)}`}
              >
                {serviceData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={CHART_COLORS.palette[index % CHART_COLORS.palette.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value: number) => formatCurrency(value)}
                contentStyle={{ backgroundColor: 'var(--paper)', borderColor: 'var(--whisper)' }}
              />
            </PieChart>
          </ResponsiveContainer>
        </ChartWrapper>
      </div>

      {/* Weight Analytics */}
      {weightAnalytics?.summary && (
        <Card className="border-whisper">
          <CardHeader>
            <CardTitle className="text-ink">Task Weight Usage</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-4 gap-4">
              <Card className="border-whisper">
                <CardContent className="p-3 text-center">
                  <p className="text-2xl font-bold text-ink">{Number(weightAnalytics.summary.totalWeight || 0).toFixed(1)}</p>
                  <p className="text-xs text-stone">Total Weight</p>
                </CardContent>
              </Card>
              <Card className="border-whisper">
                <CardContent className="p-3 text-center">
                  <p className="text-2xl font-bold text-ink">{weightAnalytics.summary.totalTasks || 0}</p>
                  <p className="text-xs text-stone">Tasks</p>
                </CardContent>
              </Card>
              <Card className="border-whisper">
                <CardContent className="p-3 text-center">
                  <p className="text-2xl font-bold text-ink">{Number(weightAnalytics.summary.avgWeight || 0).toFixed(2)}</p>
                  <p className="text-xs text-stone">Avg Weight</p>
                </CardContent>
              </Card>
              <Card className="border-whisper">
                <CardContent className="p-3 text-center">
                  <p className="text-2xl font-bold text-success">{(100 - Number(weightAnalytics.estimationAccuracy?.avgErrorPercentage || 0)).toFixed(1)}%</p>
                  <p className="text-xs text-stone">Accuracy</p>
                </CardContent>
              </Card>
            </div>
            {weightAnalytics.weightTrend && (
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={weightAnalytics.weightTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.whisper} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: CHART_COLORS.stone }} />
                  <YAxis tick={{ fontSize: 10, fill: CHART_COLORS.stone }} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--paper)', borderColor: 'var(--whisper)' }} />
                  <Line type="monotone" dataKey="totalWeight" stroke={CHART_COLORS.accent} strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      )}

      {/* Service Details Table */}
      <Card className="border-whisper">
        <CardHeader>
          <CardTitle className="text-ink">Service Details</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full">
            <thead className="border-b border-whisper">
              <tr>
                <th className="pb-2 text-left text-sm font-semibold text-stone">Service</th>
                <th className="pb-2 text-right text-sm font-semibold text-stone">Cost (USD)</th>
                <th className="pb-2 text-right text-sm font-semibold text-stone">Tokens</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-whisper">
              {serviceData.map((service) => (
                <tr key={service.name} className="hover:bg-accent-dim/20">
                  <td className="py-2 text-sm text-ink">{service.name}</td>
                  <td className="py-2 text-right text-sm text-ink">{formatCurrency(service.cost)}</td>
                  <td className="py-2 text-right text-sm text-ink">{formatTokens(service.tokens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

// Settings Tab
function SettingsTab({ config, setConfig }: { config: CreditConfig; setConfig: (c: CreditConfig) => void }) {
  const [settingsTab, setSettingsTab] = useState<'pricing' | 'packages' | 'autopilot'>('pricing');

  const settingsTabs = [
    {
      id: 'pricing',
      label: 'Pricing',
      icon: Calculator,
    },
    {
      id: 'packages',
      label: 'Packages',
      icon: ShoppingCart,
    },
    {
      id: 'autopilot',
      label: 'Autopilot',
      icon: Zap,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="flex gap-2">
        {settingsTabs.map((tab) => (
          <Button
            key={tab.id}
            variant={settingsTab === tab.id ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setSettingsTab(tab.id as typeof settingsTab)}
          >
            <tab.icon className="w-4 h-4 mr-2" />
            {tab.label}
          </Button>
        ))}
      </div>

      {settingsTab === 'pricing' && (
        <Card className="border-whisper">
          <CardContent className="p-6 space-y-6">
            {/* Base Pricing */}
            <div className="grid grid-cols-2 gap-6">
              <div>
                <Label htmlFor="baseCost" className="text-ink">Base Cost per Credit ($)</Label>
                <Input
                  id="baseCost"
                  type="number"
                  step="0.001"
                  value={config.baseCostPerCredit}
                  onChange={(e) => setConfig({ ...config, baseCostPerCredit: parseFloat(e.target.value) || 0 })}
                  className="mt-1 border-whisper"
                />
                <p className="text-xs text-stone mt-1">Your AI cost per credit</p>
              </div>
              <div>
                <Label htmlFor="margin" className="text-ink">Margin Multiplier</Label>
                <Input
                  id="margin"
                  type="number"
                  step="0.1"
                  value={config.marginMultiplier}
                  onChange={(e) => setConfig({ ...config, marginMultiplier: parseFloat(e.target.value) || 1.5 })}
                  className="mt-1 border-whisper"
                />
                <p className="text-xs text-stone mt-1">
                  Sale price: ${(config.baseCostPerCredit * config.marginMultiplier).toFixed(3)}/credit
                </p>
              </div>
            </div>

            <Separator />

            {/* Subscription Credits */}
            <div>
              <h4 className="font-medium text-ink mb-3">Monthly Credits per Plan</h4>
              <div className="grid grid-cols-4 gap-3">
                {(['free', 'pro', 'team', 'enterprise'] as const).map((tier) => (
                  <div key={tier}>
                    <Label htmlFor={`sub-${tier}`} className="text-stone capitalize text-xs">{tier}</Label>
                    <Input
                      id={`sub-${tier}`}
                      type="number"
                      value={config.subscriptionCredits[tier]}
                      onChange={(e) => setConfig({
                        ...config,
                        subscriptionCredits: { ...config.subscriptionCredits, [tier]: parseInt(e.target.value) || 0 }
                      })}
                      className="mt-1 border-whisper"
                    />
                  </div>
                ))}
              </div>
            </div>

            <Separator />

            {/* Welcome Bonus */}
            <div>
              <h4 className="font-medium text-ink mb-3">Welcome Bonus</h4>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <Label htmlFor="welcomeBonus" className="text-ink">Bonus Credits for New Users</Label>
                  <Input
                    id="welcomeBonus"
                    type="number"
                    min={0}
                    value={config.welcomeBonus}
                    onChange={(e) => setConfig({ ...config, welcomeBonus: parseInt(e.target.value) || 0 })}
                    className="mt-1 border-whisper"
                  />
                  <p className="text-xs text-stone mt-1">One-time bonus credits granted on first sign-up</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {settingsTab === 'packages' && (
        <Card className="border-whisper">
          <CardContent className="p-6 space-y-3">
            {config.creditPackages.map((pkg, index) => (
              <Card key={pkg.id} className={`border-whisper ${pkg.popular ? 'border-accent-primary bg-accent-dim' : ''}`}>
                <CardContent className="p-3 flex items-center gap-4">
                  <Input
                    type="text"
                    value={pkg.id}
                    onChange={(e) => {
                      const updated = [...config.creditPackages];
                      updated[index] = { ...pkg, id: e.target.value };
                      setConfig({ ...config, creditPackages: updated });
                    }}
                    className="w-24 border-whisper"
                    placeholder="Name"
                  />
                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      value={pkg.credits}
                      onChange={(e) => {
                        const updated = [...config.creditPackages];
                        updated[index] = { ...pkg, credits: parseInt(e.target.value) || 0 };
                        setConfig({ ...config, creditPackages: updated });
                      }}
                      className="w-20 border-whisper"
                    />
                    <span className="text-xs text-stone">credits</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-stone">$</span>
                    <Input
                      type="number"
                      value={pkg.priceUsd}
                      onChange={(e) => {
                        const updated = [...config.creditPackages];
                        updated[index] = { ...pkg, priceUsd: parseFloat(e.target.value) || 0 };
                        setConfig({ ...config, creditPackages: updated });
                      }}
                      className="w-16 border-whisper"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      value={pkg.bonusPercent}
                      onChange={(e) => {
                        const updated = [...config.creditPackages];
                        updated[index] = { ...pkg, bonusPercent: parseInt(e.target.value) || 0 };
                        setConfig({ ...config, creditPackages: updated });
                      }}
                      className="w-12 border-whisper"
                    />
                    <span className="text-xs text-stone">% bonus</span>
                  </div>
                  <label className="flex items-center gap-1 text-xs text-ink">
                    <input
                      type="checkbox"
                      checked={pkg.popular || false}
                      onChange={(e) => {
                        const updated = [...config.creditPackages];
                        updated[index] = { ...pkg, popular: e.target.checked };
                        setConfig({ ...config, creditPackages: updated });
                      }}
                      className="rounded border-whisper"
                    />
                    Popular
                  </label>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const updated = config.creditPackages.filter((_, i) => i !== index);
                      setConfig({ ...config, creditPackages: updated });
                    }}
                    className="text-error hover:text-error"
                  >
                    Remove
                  </Button>
                </CardContent>
              </Card>
            ))}
            <Button
              variant="outline"
              onClick={() => setConfig({
                ...config,
                creditPackages: [...config.creditPackages, { id: 'new', credits: 100, priceUsd: 10, bonusPercent: 0 }]
              })}
              className="w-full border-dashed border-whisper text-stone hover:text-accent-primary hover:border-accent-primary"
            >
              + Add Package
            </Button>
          </CardContent>
        </Card>
      )}

      {settingsTab === 'autopilot' && (
        <Card className="border-whisper">
          <CardContent className="p-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="creditsPerCycle" className="text-ink">Credits per Cycle</Label>
                <Input
                  id="creditsPerCycle"
                  type="number"
                  step="0.5"
                  value={config.autopilotCredits.creditsPerCycle}
                  onChange={(e) => setConfig({
                    ...config,
                    autopilotCredits: { ...config.autopilotCredits, creditsPerCycle: parseFloat(e.target.value) || 1 }
                  })}
                  className="mt-1 border-whisper"
                />
              </div>
              <div>
                <Label htmlFor="minBalance" className="text-ink">Min Balance to Run</Label>
                <Input
                  id="minBalance"
                  type="number"
                  value={config.autopilotCredits.minBalanceToRun}
                  onChange={(e) => setConfig({
                    ...config,
                    autopilotCredits: { ...config.autopilotCredits, minBalanceToRun: parseInt(e.target.value) || 1 }
                  })}
                  className="mt-1 border-whisper"
                />
              </div>
              <div>
                <Label htmlFor="maxCycles" className="text-ink">Max Cycles per Day</Label>
                <Input
                  id="maxCycles"
                  type="number"
                  value={config.autopilotCredits.maxCyclesPerDay}
                  onChange={(e) => setConfig({
                    ...config,
                    autopilotCredits: { ...config.autopilotCredits, maxCyclesPerDay: parseInt(e.target.value) || 12 }
                  })}
                  className="mt-1 border-whisper"
                />
              </div>
              <div>
                <Label htmlFor="warningThreshold" className="text-ink">Warning Threshold</Label>
                <Input
                  id="warningThreshold"
                  type="number"
                  value={config.autopilotCredits.warningThreshold}
                  onChange={(e) => setConfig({
                    ...config,
                    autopilotCredits: { ...config.autopilotCredits, warningThreshold: parseInt(e.target.value) || 10 }
                  })}
                  className="mt-1 border-whisper"
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// Transactions Tab
function TransactionsTab() {
  const { data: transactions, isLoading } = useQuery({
    queryKey: ['credit-transactions'],
    queryFn: async () => {
      const response = await api.get('/superadmin/credits/transactions', { params: { limit: 50 } });
      return response.data;
    },
  });

  const txList = transactions?.data || [];

  const columns: Column<any>[] = [
    {
      key: 'user',
      header: 'User',
      render: (tx) => (
        <span className="text-ink">{tx.userEmail || tx.userId?.substring(0, 8)}</span>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (tx) => (
        <StatusBadge
          variant={
            tx.type === 'purchase' ? 'success' :
            tx.type === 'usage' ? 'accent' :
            tx.type === 'subscription' ? 'info' :
            'default'
          }
        >
          {tx.type}
        </StatusBadge>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      className: 'text-right',
      render: (tx) => (
        <span className={`font-medium ${tx.amount > 0 ? 'text-success' : 'text-error'}`}>
          {tx.amount > 0 ? '+' : ''}{tx.amount}
        </span>
      ),
    },
    {
      key: 'description',
      header: 'Description',
      render: (tx) => (
        <span className="text-stone truncate max-w-xs">{tx.description || '—'}</span>
      ),
    },
    {
      key: 'date',
      header: 'Date',
      className: 'text-right',
      render: (tx) => (
        <span className="text-stone">{new Date(tx.createdAt).toLocaleDateString()}</span>
      ),
    },
  ];

  if (isLoading) {
    return <LoadingState variant="inline" message="Loading transactions..." />;
  }

  if (txList.length === 0) {
    return (
      <Card className="border-whisper">
        <CardContent className="p-12 text-center">
          <History className="w-12 h-12 mx-auto mb-4 text-stone opacity-50" />
          <p className="text-stone">No transactions yet</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <DataTable
      columns={columns}
      data={txList}
      rowKey={(tx) => tx.id}
      emptyMessage="No transactions found"
    />
  );
}
