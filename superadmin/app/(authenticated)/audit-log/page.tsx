'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { superadminApi } from '@/lib/api/superadmin';
import {
  PageHeader,
  StatsCard,
  DataTable,
  StatusBadge,
  SearchInput,
  FilterSelect,
  Pagination,
  LoadingState,
  type Column,
} from '@/components/shared';
import { AuditLogDetail } from '@/components/audit/AuditLogDetail';
import { AuditTimeline } from '@/components/audit/AuditTimeline';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ClipboardList, Shield, UserX, Settings } from 'lucide-react';
import { formatDateTime } from '@/lib/utils/format';
import type { AuditLogEntry } from '@/types';

export default function AuditLogPage() {
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(null);
  const limit = 20;

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['audit-log-stats'],
    queryFn: () => superadminApi.getAuditLogStats(),
    retry: false,
  });

  const { data: logsData, isLoading: logsLoading } = useQuery({
    queryKey: ['audit-logs', page, actionFilter, startDate, endDate],
    queryFn: () =>
      superadminApi.getAuditLogs({
        page,
        limit,
        action: actionFilter !== 'all' ? actionFilter : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      }),
    retry: false,
  });

  const logs = logsData?.data || [];
  const totalPages = logsData?.totalPages || 1;

  const actionOptions = [
    { value: 'all', label: 'All Actions' },
    { value: 'ban_user', label: 'Ban User' },
    { value: 'unban_user', label: 'Unban User' },
    { value: 'delete_user', label: 'Delete User' },
    { value: 'update_user', label: 'Update User' },
    { value: 'update_settings', label: 'Update Settings' },
    { value: 'revoke_integration', label: 'Revoke Integration' },
    { value: 'update_plan', label: 'Update Plan' },
    { value: 'add_credits', label: 'Add Credits' },
  ];

  const actionVariant: Record<string, 'error' | 'warning' | 'success' | 'accent' | 'info' | 'default'> = {
    ban_user: 'error',
    delete_user: 'error',
    unban_user: 'success',
    update_user: 'warning',
    update_settings: 'accent',
    update_plan: 'info',
    add_credits: 'success',
  };

  const columns: Column<AuditLogEntry>[] = [
    {
      key: 'action',
      header: 'Action',
      render: (entry) => (
        <StatusBadge variant={actionVariant[entry.action] || 'default'} size="sm">
          {entry.action.replace(/_/g, ' ')}
        </StatusBadge>
      ),
    },
    {
      key: 'admin',
      header: 'Admin',
      render: (entry) => (
        <span className="text-sm text-ink">{entry.adminEmail}</span>
      ),
    },
    {
      key: 'target',
      header: 'Target',
      render: (entry) => (
        <div>
          <span className="text-sm text-ink">{entry.targetType || '—'}</span>
          {entry.targetId && (
            <p className="text-xs text-stone">{entry.targetId.slice(0, 12)}...</p>
          )}
        </div>
      ),
    },
    {
      key: 'timestamp',
      header: 'Time',
      render: (entry) => (
        <span className="text-sm text-stone">{formatDateTime(entry.createdAt)}</span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Audit Log"
        description="Track all admin actions across the platform"
      />

      {/* Stats */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatsCard
          title="Total Actions"
          value={stats?.totalActions || 0}
          icon={ClipboardList}
          variant="accent"
        />
        <StatsCard
          title="User Actions"
          value={stats?.userActions || 0}
          icon={UserX}
          variant="warning"
        />
        <StatsCard
          title="System Changes"
          value={stats?.systemChanges || 0}
          icon={Settings}
          variant="default"
        />
      </div>

      {/* Filters */}
      <Card className="border-whisper mb-4">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-48">
              <FilterSelect
                options={actionOptions}
                value={actionFilter}
                onChange={setActionFilter}
                placeholder="Action type"
              />
            </div>
            <div>
              <Label className="text-xs text-stone mb-1 block">Start Date</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-40 border-whisper"
              />
            </div>
            <div>
              <Label className="text-xs text-stone mb-1 block">End Date</Label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-40 border-whisper"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <DataTable
        columns={columns}
        data={logs}
        loading={logsLoading}
        emptyMessage="No audit log entries found"
        onRowClick={(entry) => setSelectedEntry(entry)}
        rowKey={(entry) => entry._id}
      />

      {/* Pagination */}
      <div className="mt-4">
        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </div>

      {/* Detail Modal */}
      <AuditLogDetail
        entry={selectedEntry}
        open={!!selectedEntry}
        onClose={() => setSelectedEntry(null)}
      />
    </div>
  );
}
