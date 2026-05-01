'use client';

import { DataTable, type Column } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { formatDistanceToNow } from 'date-fns';

export interface SessionSummary {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  deliverableCount: number;
  workspace?: { id: string; name: string } | null;
  user?: { id: string; email: string; name?: string } | null;
}

const statusVariant: Record<string, 'success' | 'error' | 'warning' | 'accent' | 'default'> = {
  active: 'accent',
  completed: 'success',
  on_hold: 'warning',
  cancelled: 'error',
};

interface SessionsTableProps {
  sessions: SessionSummary[];
  loading?: boolean;
  onRowClick: (session: SessionSummary) => void;
}

const columns: Column<SessionSummary>[] = [
  {
    key: 'user',
    header: 'User',
    render: (s) => (
      <span className="text-sm text-ink truncate max-w-[160px] block">
        {s.user?.email ?? '—'}
      </span>
    ),
  },
  {
    key: 'title',
    header: 'Session',
    render: (s) => (
      <span className="text-sm font-medium text-ink truncate max-w-[200px] block">
        {s.title || 'Untitled'}
      </span>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    render: (s) => (
      <StatusBadge variant={statusVariant[s.status] || 'default'} dot size="sm">
        {s.status}
      </StatusBadge>
    ),
  },
  {
    key: 'messageCount',
    header: 'Messages',
    render: (s) => <span className="text-sm text-stone">{s.messageCount}</span>,
  },
  {
    key: 'deliverableCount',
    header: 'Deliverables',
    render: (s) => <span className="text-sm text-stone">{s.deliverableCount}</span>,
  },
  {
    key: 'createdAt',
    header: 'Created',
    render: (s) => (
      <span className="text-xs text-stone">
        {formatDistanceToNow(new Date(s.createdAt), { addSuffix: true })}
      </span>
    ),
  },
];

export function SessionsTable({ sessions, loading, onRowClick }: SessionsTableProps) {
  return (
    <DataTable
      columns={columns}
      data={sessions}
      loading={loading}
      emptyMessage="No sessions found"
      onRowClick={onRowClick}
      rowKey={(s) => s.id}
    />
  );
}
