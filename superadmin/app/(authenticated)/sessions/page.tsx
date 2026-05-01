'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { MessageSquare } from 'lucide-react';
import {
  formatDistanceToNow,
  isToday,
  isYesterday,
  isThisWeek,
  parseISO,
} from 'date-fns';
import { superadminApi } from '@/lib/api/superadmin';
import { SearchInput } from '@/components/shared/SearchInput';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { LoadingState } from '@/components/shared/LoadingState';
import { PageHeader } from '@/components/shared/PageHeader';
import { cn } from '@/lib/utils';

const STATUS_OPTIONS = [
  { label: 'All Statuses', value: '' },
  { label: 'Active', value: 'active' },
  { label: 'Completed', value: 'completed' },
  { label: 'On Hold', value: 'on_hold' },
  { label: 'Cancelled', value: 'cancelled' },
];

type SessionSummary = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  deliverableCount: number;
  workspace?: { id: string; name: string } | null;
  user?: { id: string; email: string; name?: string } | null;
};

type DateGroup = 'Today' | 'Yesterday' | 'This Week' | 'Earlier';

function getDateGroup(dateStr: string): DateGroup {
  const date = parseISO(dateStr);
  if (isToday(date)) return 'Today';
  if (isYesterday(date)) return 'Yesterday';
  if (isThisWeek(date, { weekStartsOn: 1 })) return 'This Week';
  return 'Earlier';
}

const GROUP_ORDER: DateGroup[] = ['Today', 'Yesterday', 'This Week', 'Earlier'];

const statusVariant: Record<string, 'success' | 'error' | 'warning' | 'accent' | 'default'> = {
  active: 'accent',
  completed: 'success',
  on_hold: 'warning',
  cancelled: 'error',
};

function getInitials(email?: string, name?: string): string {
  if (name) {
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return parts[0][0].toUpperCase();
  }
  if (email) return email[0].toUpperCase();
  return '?';
}

interface SessionRowProps {
  session: SessionSummary;
  onNavigate: (id: string) => void;
}

function SessionRow({ session, onNavigate }: SessionRowProps) {
  const initials = getInitials(session.user?.email, session.user?.name);
  const relativeTime = formatDistanceToNow(parseISO(session.updatedAt), { addSuffix: true });

  return (
    <button
      type="button"
      onClick={() => onNavigate(session.id)}
      className="w-full flex items-center gap-4 rounded-lg border border-whisper bg-paper px-4 py-3.5 text-left transition-colors hover:bg-whisper/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
    >
      {/* Avatar */}
      <div className="shrink-0 flex h-9 w-9 items-center justify-center rounded-full bg-accent-dim text-accent-primary text-sm font-semibold select-none">
        {initials}
      </div>

      {/* Middle: email, title, counts */}
      <div className="min-w-0 flex-1">
        {session.user?.email && (
          <p className="text-xs text-stone truncate mb-0.5">{session.user.email}</p>
        )}
        <p className="text-sm font-medium text-ink truncate leading-snug">
          {session.title || 'Untitled Context'}
        </p>
        <p className="text-xs text-stone mt-0.5">
          {session.messageCount} {session.messageCount === 1 ? 'msg' : 'msgs'}
          {session.deliverableCount > 0 && (
            <> &middot; {session.deliverableCount} {session.deliverableCount === 1 ? 'deliverable' : 'deliverables'}</>
          )}
        </p>
      </div>

      {/* Right: timestamp + status */}
      <div className="shrink-0 flex flex-col items-end gap-1.5">
        <span className="text-xs text-stone whitespace-nowrap">{relativeTime}</span>
        <StatusBadge variant={statusVariant[session.status] ?? 'default'} dot size="sm">
          {session.status.replace('_', ' ')}
        </StatusBadge>
      </div>
    </button>
  );
}

interface DateGroupSectionProps {
  label: DateGroup;
  sessions: SessionSummary[];
  onNavigate: (id: string) => void;
}

function DateGroupSection({ label, sessions, onNavigate }: DateGroupSectionProps) {
  return (
    <div>
      <div className="sticky top-0 z-10 -mx-1 px-1 pb-1 pt-0.5">
        <span className="inline-block text-xs font-semibold uppercase tracking-wide text-stone/60 bg-whisper/80 px-2 py-0.5 rounded">
          {label}
        </span>
      </div>
      <div className="mt-1 space-y-1.5">
        {sessions.map((session) => (
          <SessionRow
            key={session.id}
            session={session}
            onNavigate={onNavigate}
          />
        ))}
      </div>
    </div>
  );
}

export default function SessionsPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['superadmin-sessions', { search, status }],
    queryFn: () =>
      superadminApi.getSessions({
        search: search || undefined,
        status: status || undefined,
        limit: 100,
      }),
    refetchInterval: 30_000,
  });

  const sessions: SessionSummary[] = data?.data ?? [];

  const grouped = useMemo(() => {
    const map = new Map<DateGroup, SessionSummary[]>();
    for (const group of GROUP_ORDER) {
      map.set(group, []);
    }
    for (const session of sessions) {
      const group = getDateGroup(session.updatedAt);
      map.get(group)!.push(session);
    }
    return map;
  }, [sessions]);

  const hasAnySessions = sessions.length > 0;
  const nonEmptyGroups = GROUP_ORDER.filter((g) => (grouped.get(g)?.length ?? 0) > 0);

  return (
    <div>
      <PageHeader
        title="Contexts"
        description="All user chat contexts across the platform"
      />

      {/* Filters */}
      <div className="mb-5 flex items-center gap-3 flex-wrap">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search by title or user email..."
          className="flex-1 min-w-[200px]"
        />
        <FilterSelect
          value={status}
          onChange={setStatus}
          options={STATUS_OPTIONS}
          className="w-44"
        />
      </div>

      {/* Timeline */}
      {isLoading ? (
        <LoadingState message="Loading contexts..." />
      ) : !hasAnySessions ? (
        <EmptyState
          icon={MessageSquare}
          title="No contexts found"
          description={
            search || status
              ? 'Try adjusting your filters to find what you are looking for.'
              : 'User chat contexts will appear here once sessions are created.'
          }
        />
      ) : (
        <div className="space-y-6">
          {nonEmptyGroups.map((group) => (
            <DateGroupSection
              key={group}
              label={group}
              sessions={grouped.get(group)!}
              onNavigate={(id) => router.push(`/sessions/${id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
