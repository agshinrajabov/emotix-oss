'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Plus,
  MoreHorizontal,
  Pencil,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Tag,
  TrendingUp,
  Users,
  DollarSign,
  BarChart3,
} from 'lucide-react';
import { promosApi, type PromoCodeItem } from '@/lib/api/promos';
import {
  PageHeader,
  StatsCard,
  DataTable,
  StatusBadge,
  SearchInput,
  FilterSelect,
  ConfirmDialog,
  Pagination,
  PageTransition,
  type Column,
} from '@/components/shared';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

// =============================================================================
// Helpers
// =============================================================================

const STATUS_VARIANT: Record<string, 'success' | 'default' | 'error'> = {
  active: 'success',
  disabled: 'default',
  expired: 'error',
};

function formatDiscount(item: PromoCodeItem): string {
  const { discountType, discountValue, discountDuration, durationInMonths } = item;

  let valueStr = '';
  if (discountType === 'percentage') {
    valueStr = `${discountValue}% off`;
  } else if (discountType === 'fixed_amount') {
    valueStr = `$${discountValue} off`;
  } else {
    valueStr = `${discountValue} day trial`;
  }

  if (discountType === 'trial_extension') return valueStr;

  if (discountDuration === 'once') return `${valueStr} (once)`;
  if (discountDuration === 'forever') return `${valueStr} forever`;
  if (discountDuration === 'repeating' && durationInMonths) {
    return `${valueStr} for ${durationInMonths} mo`;
  }
  return valueStr;
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

// =============================================================================
// Page
// =============================================================================

export default function PromosPage() {
  const queryClient = useQueryClient();

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [page, setPage] = useState(1);
  const limit = 20;

  // Delete confirmation
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // =========================================================================
  // Queries
  // =========================================================================

  const { data: listData, isLoading } = useQuery({
    queryKey: ['promos', { search, status: statusFilter, channel: channelFilter, page, limit }],
    queryFn: () =>
      promosApi.list({
        search: search || undefined,
        status: statusFilter || undefined,
        channel: channelFilter || undefined,
        page,
        limit,
      }),
  });

  const { data: analytics } = useQuery({
    queryKey: ['promos-analytics'],
    queryFn: () => promosApi.analytics(),
  });

  const promos: PromoCodeItem[] = listData?.data || [];
  const total = listData?.total || 0;
  const totalPages = listData?.totalPages || Math.ceil(total / limit);

  // =========================================================================
  // Mutations
  // =========================================================================

  const toggleMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'disabled' }) =>
      promosApi.toggleStatus(id, status),
    onSuccess: (_data, variables) => {
      toast.success(`Promo code ${variables.status === 'active' ? 'activated' : 'disabled'}`);
      queryClient.invalidateQueries({ queryKey: ['promos'] });
      queryClient.invalidateQueries({ queryKey: ['promos-analytics'] });
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'Failed to toggle status');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => promosApi.delete(id),
    onSuccess: () => {
      toast.success('Promo code deleted');
      queryClient.invalidateQueries({ queryKey: ['promos'] });
      queryClient.invalidateQueries({ queryKey: ['promos-analytics'] });
      setDeleteId(null);
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'Failed to delete promo code');
    },
  });

  // =========================================================================
  // Unique channels for filter
  // =========================================================================

  const uniqueChannels = Array.from(
    new Set(promos.map((p) => p.channel).filter(Boolean))
  ).sort();

  // =========================================================================
  // Table Columns
  // =========================================================================

  const columns: Column<PromoCodeItem>[] = [
    {
      key: 'code',
      header: 'Code',
      render: (item) => (
        <span className="font-mono text-sm font-semibold text-ink">{item.code}</span>
      ),
    },
    {
      key: 'discount',
      header: 'Discount',
      render: (item) => <span className="text-sm text-ink">{formatDiscount(item)}</span>,
    },
    {
      key: 'channel',
      header: 'Channel',
      render: (item) => (
        <span className="inline-flex items-center rounded-full bg-accent-dim px-2.5 py-0.5 text-xs font-medium text-accent-primary">
          {item.channel}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (item) => (
        <StatusBadge variant={STATUS_VARIANT[item.status]} dot>
          {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
        </StatusBadge>
      ),
    },
    {
      key: 'redemptions',
      header: 'Redemptions',
      render: (item) => (
        <div className="text-sm text-ink">
          <span className="font-medium">{item.totalRedemptions}</span>
          {item.maxRedemptions && (
            <span className="text-stone"> / {item.maxRedemptions}</span>
          )}
        </div>
      ),
    },
    {
      key: 'expires',
      header: 'Expires',
      render: (item) => (
        <span className="text-xs text-stone">{formatDate(item.expiresAt)}</span>
      ),
    },
    {
      key: 'actions',
      header: '',
      className: 'w-10',
      render: (item) => {
        const isActive = item.status === 'active';
        const isExpired = item.status === 'expired';

        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <MoreHorizontal size={16} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={`/promos/${item.id}/edit`} className="flex items-center">
                  <Pencil size={14} className="mr-2" />
                  Edit
                </Link>
              </DropdownMenuItem>

              {!isExpired && (
                <DropdownMenuItem
                  onClick={() =>
                    toggleMutation.mutate({
                      id: item.id,
                      status: isActive ? 'disabled' : 'active',
                    })
                  }
                >
                  {isActive ? (
                    <>
                      <ToggleLeft size={14} className="mr-2" />
                      Disable
                    </>
                  ) : (
                    <>
                      <ToggleRight size={14} className="mr-2" />
                      Activate
                    </>
                  )}
                </DropdownMenuItem>
              )}

              <DropdownMenuSeparator />

              <DropdownMenuItem
                className="text-error"
                onClick={() => setDeleteId(item.id)}
              >
                <Trash2 size={14} className="mr-2" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];

  // =========================================================================
  // Render
  // =========================================================================

  return (
    <PageTransition>
      <div className="space-y-6">
        <PageHeader
          title="Promo Codes"
          description="Manage promotional codes for campaigns and partnerships"
        />

        {/* Stats */}
        {analytics && (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <StatsCard
              title="Total Promos"
              value={analytics.totalPromos}
              icon={Tag}
            />
            <StatsCard
              title="Active"
              value={analytics.activePromos}
              icon={TrendingUp}
              variant="success"
            />
            <StatsCard
              title="Total Redemptions"
              value={analytics.totalRedemptions}
              icon={Users}
              variant="accent"
            />
            <StatsCard
              title="Discount Given"
              value={`$${(analytics.totalDiscountGiven || 0).toLocaleString()}`}
              icon={DollarSign}
              variant="warning"
            />
          </div>
        )}

        {/* Toolbar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 gap-3">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search by code or channel..."
              className="max-w-xs"
            />
            <FilterSelect
              value={statusFilter || 'all'}
              onChange={(v) => {
                setStatusFilter(v === 'all' ? '' : v);
                setPage(1);
              }}
              options={[
                { label: 'All Statuses', value: 'all' },
                { label: 'Active', value: 'active' },
                { label: 'Disabled', value: 'disabled' },
                { label: 'Expired', value: 'expired' },
              ]}
            />
            {uniqueChannels.length > 1 && (
              <FilterSelect
                value={channelFilter || 'all'}
                onChange={(v) => {
                  setChannelFilter(v === 'all' ? '' : v);
                  setPage(1);
                }}
                options={[
                  { label: 'All Channels', value: 'all' },
                  ...uniqueChannels.map((ch) => ({ label: ch, value: ch })),
                ]}
              />
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link href="/promos/analytics">
                <BarChart3 size={16} />
                Analytics
              </Link>
            </Button>
            <Button asChild className="gap-2 bg-accent-primary hover:bg-accent-hover text-white">
              <Link href="/promos/new">
                <Plus size={16} />
                Create New
              </Link>
            </Button>
          </div>
        </div>

        {/* Table */}
        <DataTable
          columns={columns}
          data={promos}
          loading={isLoading}
          emptyMessage="No promo codes found"
          rowKey={(item) => item.id}
        />

        {totalPages > 1 && (
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        )}

        {/* Delete Confirmation */}
        <ConfirmDialog
          open={!!deleteId}
          onClose={() => setDeleteId(null)}
          onConfirm={() => deleteId && deleteMutation.mutate(deleteId)}
          title="Delete Promo Code"
          description="Are you sure you want to delete this promo code? This action cannot be undone. Existing redemptions will not be affected."
          confirmLabel="Delete"
          variant="destructive"
          loading={deleteMutation.isPending}
        />
      </div>
    </PageTransition>
  );
}
