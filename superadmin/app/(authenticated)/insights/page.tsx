'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { useState } from 'react';
import {
  UserX,
  MessageSquareOff,
  TrendingDown,
  Zap,
  CreditCard,
  Users,
  Copy,
  Check,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatsCard } from '@/components/shared/StatsCard';
import { LoadingState } from '@/components/shared/LoadingState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

interface SegmentUser {
  id: string;
  email: string;
  name: string | null;
  registeredAt: string;
  lastActivity?: string;
  messageCount?: number;
  balance?: number;
  planTier?: string;
}

interface InsightsData {
  summary: {
    totalUsers: number;
    neverUsed: number;
    neverChatted: number;
    churning: number;
    engaged: number;
    outOfCredits: number;
  };
  segments: {
    neverUsed: SegmentUser[];
    neverChatted: SegmentUser[];
    churning: SegmentUser[];
    engaged: SegmentUser[];
    outOfCredits: SegmentUser[];
  };
}

type SegmentKey = keyof InsightsData['segments'];

const SEGMENT_CONFIG: {
  key: SegmentKey;
  label: string;
  description: string;
  icon: LucideIcon;
  color: string;
  statVariant: 'error' | 'warning' | 'accent' | 'success' | 'default';
}[] = [
  {
    key: 'neverUsed',
    label: 'Never Used',
    description: 'Registered but never created a workspace',
    icon: UserX,
    color: 'text-[var(--error)]',
    statVariant: 'error',
  },
  {
    key: 'neverChatted',
    label: 'Never Chatted',
    description: 'Created workspace but sent zero messages',
    icon: MessageSquareOff,
    color: 'text-[var(--warning)]',
    statVariant: 'warning',
  },
  {
    key: 'churning',
    label: 'Churning (7+ days)',
    description: 'Were active but no activity in 7+ days',
    icon: TrendingDown,
    color: 'text-[var(--error)]',
    statVariant: 'error',
  },
  {
    key: 'engaged',
    label: 'Engaged',
    description: 'Active in the last 7 days',
    icon: Zap,
    color: 'text-[var(--success)]',
    statVariant: 'success',
  },
  {
    key: 'outOfCredits',
    label: 'Out of Credits',
    description: 'Used credits but balance is zero',
    icon: CreditCard,
    color: 'text-[var(--warning)]',
    statVariant: 'warning',
  },
];

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return '1 day ago';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? '1 month ago' : `${months} months ago`;
}

function SegmentPanel({
  config,
  users,
  count,
}: {
  config: typeof SEGMENT_CONFIG[0];
  users: SegmentUser[];
  count: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const Icon = config.icon;

  const copyEmails = () => {
    const emails = users.map((u) => u.email).join(', ');
    navigator.clipboard.writeText(emails);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="border border-whisper rounded-lg bg-paper">
      <div className="flex items-center justify-between px-4 py-3">
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-2.5 text-left hover:opacity-80 transition-opacity"
        >
          {expanded ? <ChevronDown size={14} className="text-stone" /> : <ChevronRight size={14} className="text-stone" />}
          <Icon size={16} className={config.color} />
          <span className="text-sm font-semibold text-ink">
            {config.label}
          </span>
          <span className="text-sm text-stone font-normal">({count})</span>
          <span className="text-xs text-stone hidden sm:inline">— {config.description}</span>
        </button>
        {count > 0 && (
          <Button variant="ghost" size="sm" onClick={copyEmails} className="text-xs gap-1.5 h-7 px-2">
            {copied ? <Check size={12} className="text-success" /> : <Copy size={12} />}
            {copied ? 'Copied!' : 'Copy Emails'}
          </Button>
        )}
      </div>
      {expanded && count > 0 && (
        <div className="border-t border-whisper">
          <table className="w-full text-sm">
            <thead className="bg-[var(--accent-dim)]/30">
              <tr>
                <th className="text-left py-1.5 px-4 text-xs font-medium text-stone">Email</th>
                <th className="text-left py-1.5 px-4 text-xs font-medium text-stone">Name</th>
                <th className="text-left py-1.5 px-4 text-xs font-medium text-stone">Registered</th>
                {config.key === 'churning' || config.key === 'engaged' ? (
                  <th className="text-left py-1.5 px-4 text-xs font-medium text-stone">Last Active</th>
                ) : null}
                {config.key === 'engaged' ? (
                  <th className="text-right py-1.5 px-4 text-xs font-medium text-stone">Messages</th>
                ) : null}
                {config.key === 'outOfCredits' ? (
                  <>
                    <th className="text-right py-1.5 px-4 text-xs font-medium text-stone">Balance</th>
                    <th className="text-left py-1.5 px-4 text-xs font-medium text-stone">Plan</th>
                  </>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-whisper">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[var(--accent-dim)]/10">
                  <td className="py-1.5 px-4 text-ink">{u.email}</td>
                  <td className="py-1.5 px-4 text-stone">{u.name || '—'}</td>
                  <td className="py-1.5 px-4 text-stone">{timeAgo(u.registeredAt)}</td>
                  {(config.key === 'churning' || config.key === 'engaged') && (
                    <td className="py-1.5 px-4 text-stone">
                      {u.lastActivity ? timeAgo(u.lastActivity) : '—'}
                    </td>
                  )}
                  {config.key === 'engaged' && (
                    <td className="py-1.5 px-4 text-right text-ink font-medium">{u.messageCount}</td>
                  )}
                  {config.key === 'outOfCredits' && (
                    <>
                      <td className="py-1.5 px-4 text-right text-error font-medium">{u.balance}</td>
                      <td className="py-1.5 px-4 text-stone capitalize">{u.planTier}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {expanded && count === 0 && (
        <div className="border-t border-whisper px-4 py-3">
          <p className="text-sm text-stone text-center">No users in this segment</p>
        </div>
      )}
    </div>
  );
}

export default function InsightsPage() {
  const { data, isLoading } = useQuery<InsightsData>({
    queryKey: ['user-insights'],
    queryFn: async () => {
      const res = await api.get('/superadmin/insights/segments');
      return res.data;
    },
  });

  if (isLoading || !data) {
    return (
      <div className="p-8">
        <LoadingState message="Analyzing user segments..." />
      </div>
    );
  }

  const { summary, segments } = data;

  return (
    <div className="p-8 space-y-6">
      <PageHeader
        title="User Insights"
        description="User segments for re-engagement, marketing campaigns, and churn prevention"
      />

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatsCard title="Total Users" value={summary.totalUsers} icon={Users} />
        {SEGMENT_CONFIG.map((seg) => (
          <StatsCard
            key={seg.key}
            title={seg.label}
            value={summary[seg.key]}
            icon={seg.icon}
            variant={seg.statVariant}
          />
        ))}
      </div>

      {/* Funnel visualization */}
      <Card className="border-whisper">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-ink">Activation Funnel</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2">
            {[
              { label: 'Registered', value: summary.totalUsers, color: 'bg-[var(--stone)]' },
              { label: 'Created Workspace', value: summary.totalUsers - summary.neverUsed, color: 'bg-[var(--warning)]' },
              { label: 'Sent Message', value: summary.engaged + summary.churning, color: 'bg-[var(--accent)]' },
              { label: 'Active (7d)', value: summary.engaged, color: 'bg-[var(--success)]' },
            ].map((step, i) => {
              const pct = summary.totalUsers > 0 ? Math.round((step.value / summary.totalUsers) * 100) : 0;
              return (
                <div key={step.label} className="flex-1 text-center">
                  <div className="h-10 rounded-lg flex items-center justify-center relative overflow-hidden bg-[var(--whisper)]">
                    <div
                      className={`absolute inset-y-0 left-0 ${step.color} opacity-20 rounded-lg`}
                      style={{ width: `${pct}%` }}
                    />
                    <span className="text-lg font-bold text-ink relative z-10">{step.value}</span>
                  </div>
                  <p className="text-xs text-stone mt-1.5">{step.label}</p>
                  <p className="text-xs font-medium text-ink">{pct}%</p>
                  {i < 3 && (
                    <div className="hidden lg:block absolute" />
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Segment panels */}
      <div className="space-y-2">
        {SEGMENT_CONFIG.map((seg) => (
          <SegmentPanel
            key={seg.key}
            config={seg}
            users={segments[seg.key]}
            count={summary[seg.key]}
          />
        ))}
      </div>
    </div>
  );
}
