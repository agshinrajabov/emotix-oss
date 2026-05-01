'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { superadminApi } from '@/lib/api/superadmin';
import { StartupApplicationListItem, ApplicationStatus, CreditGrantStatus } from '@/types';
import { PageHeader } from '@/components/shared/PageHeader';
import { DataTable, Column } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { SearchInput } from '@/components/shared/SearchInput';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { LoadingState } from '@/components/shared/LoadingState';
import { StatsCard } from '@/components/shared/StatsCard';
import { ApplicationDetailPanel } from '@/components/shared/ApplicationDetailPanel';

function getApplicationStatusVariant(
  status: ApplicationStatus,
): 'default' | 'warning' | 'success' | 'error' {
  switch (status) {
    case 'pending':
      return 'warning';
    case 'approved':
      return 'success';
    case 'rejected':
      return 'error';
    default:
      return 'default';
  }
}

function getCreditGrantVariant(
  status: CreditGrantStatus,
): 'default' | 'warning' | 'success' {
  switch (status) {
    case 'granted':
      return 'success';
    case 'pending':
      return 'warning';
    case 'not_applicable':
    default:
      return 'default';
  }
}

function formatStage(stage: string): string {
  return stage.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatIndustry(industry: string): string {
  return industry.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function ApplicationsPage() {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedApplicationId, setSelectedApplicationId] = useState<string | null>(null);

  const { data: applicationsData, isLoading } = useQuery({
    queryKey: ['superadmin-applications', statusFilter, searchQuery],
    queryFn: () =>
      superadminApi.getApplications({
        status: statusFilter === 'all' ? undefined : statusFilter,
        search: searchQuery || undefined,
        limit: 100,
      }),
  });

  const applications: StartupApplicationListItem[] = applicationsData?.data ?? [];

  const total = applications.length;
  const pending = applications.filter((a) => a.status === 'pending').length;
  const approved = applications.filter((a) => a.status === 'approved').length;
  const rejected = applications.filter((a) => a.status === 'rejected').length;

  const columns: Column<StartupApplicationListItem>[] = [
    {
      key: 'startupName',
      header: 'Startup',
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-accent-dim rounded-lg flex items-center justify-center shrink-0">
            <FileText size={15} className="text-accent-primary" />
          </div>
          <span className="font-medium text-ink">{row.startupName}</span>
        </div>
      ),
    },
    {
      key: 'founderName',
      header: 'Founder',
      render: (row) => (
        <div>
          <p className="text-ink">{row.founderName}</p>
          <p className="text-sm text-stone">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'stage',
      header: 'Stage',
      render: (row) => (
        <span className="text-stone text-sm">{formatStage(row.stage)}</span>
      ),
    },
    {
      key: 'industry',
      header: 'Industry',
      render: (row) => (
        <span className="text-stone text-sm">{formatIndustry(row.industry)}</span>
      ),
    },
    {
      key: 'createdAt',
      header: 'Submitted',
      render: (row) => (
        <span className="text-stone text-sm">
          {new Date(row.createdAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge variant={getApplicationStatusVariant(row.status)} dot>
          {row.status.charAt(0).toUpperCase() + row.status.slice(1)}
        </StatusBadge>
      ),
    },
    {
      key: 'creditGrantStatus',
      header: 'Credits',
      render: (row) => {
        if (row.creditGrantStatus === 'not_applicable') return null;
        const label =
          row.creditGrantStatus === 'granted'
            ? 'Granted'
            : 'Pending Grant';
        return (
          <StatusBadge variant={getCreditGrantVariant(row.creditGrantStatus)} size="sm">
            {label}
          </StatusBadge>
        );
      },
    },
  ];

  return (
    <div className="p-8">
      <PageHeader
        title="Startup Applications"
        description="Review and manage Emotix for Startups program applications"
      />

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        <StatsCard title="Total" value={total} icon={FileText} variant="accent" />
        <StatsCard title="Pending" value={pending} icon={FileText} variant="warning" />
        <StatsCard title="Approved" value={approved} icon={FileText} variant="success" />
        <StatsCard title="Rejected" value={rejected} icon={FileText} variant="error" />
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="flex-1 max-w-md">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search startups, founders, emails..."
          />
        </div>
        <FilterSelect
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All Status' },
            { value: 'pending', label: 'Pending' },
            { value: 'approved', label: 'Approved' },
            { value: 'rejected', label: 'Rejected' },
          ]}
          className="w-44"
        />
      </div>

      {/* Table */}
      {isLoading ? (
        <LoadingState message="Loading applications..." />
      ) : (
        <DataTable
          columns={columns}
          data={applications}
          emptyMessage="No applications found"
          onRowClick={(row) => setSelectedApplicationId(row.id)}
          rowKey={(row) => row.id}
        />
      )}

      {/* Detail panel */}
      {selectedApplicationId && (
        <ApplicationDetailPanel
          applicationId={selectedApplicationId}
          onClose={() => setSelectedApplicationId(null)}
        />
      )}
    </div>
  );
}
