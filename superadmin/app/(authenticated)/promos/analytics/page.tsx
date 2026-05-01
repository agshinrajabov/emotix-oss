'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowLeft,
  RefreshCw,
  Download,
} from 'lucide-react';
import { promosApi, type PromoAnalyticsDetailed } from '@/lib/api/promos';
import { PromoAnalytics } from '@/components/promos/PromoAnalytics';
import {
  PageHeader,
  LoadingState,
  EmptyState,
  PageTransition,
} from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

// =============================================================================
// Helpers
// =============================================================================

function defaultStartDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString().split('T')[0];
}

function defaultEndDate(): string {
  return new Date().toISOString().split('T')[0];
}

// =============================================================================
// Page
// =============================================================================

export default function PromoAnalyticsPage() {
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [endDate, setEndDate] = useState(defaultEndDate);

  // =========================================================================
  // Fetch analytics
  // =========================================================================

  const {
    data,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery<PromoAnalyticsDetailed>({
    queryKey: ['promo-analytics-detailed', startDate, endDate],
    queryFn: () =>
      promosApi.analyticsDetailed({
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      }),
  });

  // =========================================================================
  // CSV Export
  // =========================================================================

  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    try {
      setExporting(true);
      const response = await promosApi.exportCsv({
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      const blob = new Blob([response], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `promo-analytics-${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('CSV exported successfully');
    } catch {
      toast.error('Failed to export CSV');
    } finally {
      setExporting(false);
    }
  };

  // =========================================================================
  // Render
  // =========================================================================

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Header */}
        <PageHeader
          title="Promo Analytics"
          description="Redemption trends, channel performance, and discount impact"
          actions={
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="gap-1.5 text-stone hover:text-ink"
            >
              <Link href="/promos">
                <ArrowLeft size={16} />
                Back to Promos
              </Link>
            </Button>
          }
        />

        {/* Toolbar: date range + actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label className="text-xs text-stone">Start Date</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-40"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-stone">End Date</Label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-40"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="gap-1.5"
            >
              <RefreshCw
                size={14}
                className={isFetching ? 'animate-spin' : ''}
              />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={handleExport}
              disabled={exporting || !data}
              className="gap-1.5 bg-accent-primary hover:bg-accent-hover text-white"
            >
              <Download size={14} />
              {exporting ? 'Exporting...' : 'Export CSV'}
            </Button>
          </div>
        </div>

        {/* Content */}
        {isLoading ? (
          <LoadingState variant="full-page" message="Loading analytics..." />
        ) : isError ? (
          <EmptyState
            title="Failed to load analytics"
            description="Something went wrong while fetching promo analytics. Please try again."
          />
        ) : data ? (
          <PromoAnalytics data={data} />
        ) : (
          <EmptyState
            title="No analytics data"
            description="There is no promo code analytics data for the selected date range."
          />
        )}
      </div>
    </PageTransition>
  );
}
