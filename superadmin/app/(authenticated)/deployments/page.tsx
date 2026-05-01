'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { superadminApi } from '@/lib/api/superadmin';
import {
  PageHeader,
  DataTable,
  StatusBadge,
  LoadingState,
  ConfirmDialog,
  type Column,
} from '@/components/shared';
import { ServiceStatusCard } from '@/components/deployments/ServiceStatusCard';
import { DeploymentDetail } from '@/components/deployments/DeploymentDetail';
import { TriggerDeployModal } from '@/components/deployments/TriggerDeployModal';
import { Button } from '@/components/ui/button';
import { Rocket } from 'lucide-react';
import { formatDateTime } from '@/lib/utils/format';
import { toast } from 'sonner';
import type { Deployment, ServiceStatus } from '@/types';

const statusVariant: Record<string, 'success' | 'error' | 'warning' | 'accent' | 'default'> = {
  success: 'success',
  failed: 'error',
  building: 'warning',
  deploying: 'accent',
  pending: 'default',
  rolled_back: 'warning',
};

export default function DeploymentsPage() {
  const queryClient = useQueryClient();
  const [triggerOpen, setTriggerOpen] = useState(false);
  const [selectedDeployment, setSelectedDeployment] = useState<Deployment | null>(null);
  const [rollbackTarget, setRollbackTarget] = useState<string | null>(null);

  const { data: services, isLoading: servicesLoading } = useQuery({
    queryKey: ['service-statuses'],
    queryFn: () => superadminApi.getServiceStatuses(),
    refetchInterval: 30000,
    retry: false,
  });

  const { data: deploymentsData, isLoading: deploymentsLoading } = useQuery({
    queryKey: ['deployments'],
    queryFn: () => superadminApi.getDeployments({ limit: 50 }),
    retry: false,
  });

  const triggerMutation = useMutation({
    mutationFn: (data: { service: string; branch: string }) => superadminApi.triggerDeploy(data),
    onSuccess: () => {
      toast.success('Deployment triggered successfully');
      queryClient.invalidateQueries({ queryKey: ['deployments'] });
      setTriggerOpen(false);
    },
    onError: () => toast.error('Failed to trigger deployment'),
  });

  const rollbackMutation = useMutation({
    mutationFn: (id: string) => superadminApi.rollbackDeploy(id),
    onSuccess: () => {
      toast.success('Rollback initiated');
      queryClient.invalidateQueries({ queryKey: ['deployments'] });
      setRollbackTarget(null);
    },
    onError: () => toast.error('Rollback failed'),
  });

  const deployments: Deployment[] = deploymentsData?.data || [];
  const serviceStatuses: ServiceStatus[] = services?.data || [];

  const columns: Column<Deployment>[] = [
    {
      key: 'service',
      header: 'Service',
      render: (d) => <span className="text-sm font-medium text-ink capitalize">{d.service}</span>,
    },
    {
      key: 'version',
      header: 'Version',
      render: (d) => <span className="text-xs font-mono text-stone">{d.version}</span>,
    },
    {
      key: 'branch',
      header: 'Branch',
      render: (d) => <span className="text-xs font-mono text-ink">{d.branch}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (d) => (
        <StatusBadge variant={statusVariant[d.status] || 'default'} dot size="sm">
          {d.status}
        </StatusBadge>
      ),
    },
    {
      key: 'triggeredBy',
      header: 'Triggered By',
      render: (d) => <span className="text-sm text-stone">{d.triggeredBy || '—'}</span>,
    },
    {
      key: 'startedAt',
      header: 'Started',
      render: (d) => <span className="text-sm text-stone">{formatDateTime(d.startedAt)}</span>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Deployments"
        description="View, trigger, and rollback deployments"
        actions={
          <Button
            onClick={() => setTriggerOpen(true)}
            className="bg-accent-primary hover:bg-accent-hover text-white"
          >
            <Rocket size={16} className="mr-2" />
            New Deploy
          </Button>
        }
      />

      {/* Service Status Cards */}
      {servicesLoading ? (
        <LoadingState variant="skeleton" rows={1} />
      ) : (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {serviceStatuses.map((service) => (
            <ServiceStatusCard key={service.service} service={service} />
          ))}
        </div>
      )}

      {/* Deployment History */}
      <DataTable
        columns={columns}
        data={deployments}
        loading={deploymentsLoading}
        emptyMessage="No deployments found"
        onRowClick={(d) => setSelectedDeployment(d)}
        rowKey={(d) => d._id}
      />

      {/* Trigger Deploy Modal */}
      <TriggerDeployModal
        open={triggerOpen}
        onClose={() => setTriggerOpen(false)}
        onTrigger={(service, branch) => triggerMutation.mutate({ service, branch })}
        loading={triggerMutation.isPending}
      />

      {/* Deployment Detail Modal */}
      <DeploymentDetail
        deployment={selectedDeployment}
        open={!!selectedDeployment}
        onClose={() => setSelectedDeployment(null)}
        onRollback={(id) => {
          setSelectedDeployment(null);
          setRollbackTarget(id);
        }}
      />

      {/* Rollback Confirm */}
      <ConfirmDialog
        open={!!rollbackTarget}
        onClose={() => setRollbackTarget(null)}
        onConfirm={() => rollbackTarget && rollbackMutation.mutate(rollbackTarget)}
        title="Confirm Rollback"
        description="This will rollback the deployment to the previous version. Are you sure?"
        confirmLabel="Rollback"
        variant="destructive"
        loading={rollbackMutation.isPending}
      />
    </div>
  );
}
