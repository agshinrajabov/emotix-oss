'use client';

import { useQuery } from '@tanstack/react-query';
import { superadminApi } from '@/lib/api/superadmin';
import { Modal } from '@/components/shared';
import { StatusBadge, LoadingState } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { Deployment } from '@/types';
import { formatDateTime } from '@/lib/utils/format';
import { RotateCcw } from 'lucide-react';

const statusVariant: Record<string, 'success' | 'error' | 'warning' | 'accent' | 'default'> = {
  success: 'success',
  failed: 'error',
  building: 'warning',
  deploying: 'accent',
  pending: 'default',
  rolled_back: 'warning',
};

interface DeploymentDetailProps {
  deployment: Deployment | null;
  open: boolean;
  onClose: () => void;
  onRollback?: (id: string) => void;
}

export function DeploymentDetail({ deployment, open, onClose, onRollback }: DeploymentDetailProps) {
  const { data: logs } = useQuery({
    queryKey: ['deployment-logs', deployment?._id],
    queryFn: () => superadminApi.getDeploymentLogs(deployment!._id),
    enabled: !!deployment?._id,
  });

  if (!deployment) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Deployment — ${deployment.service}`}
      size="lg"
      footer={
        deployment.status === 'success' && onRollback ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onRollback(deployment._id)}
            className="text-warning border-warning-border hover:bg-warning-bg"
          >
            <RotateCcw size={14} className="mr-1.5" />
            Rollback
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {/* Info Grid */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-xs text-stone">Service</p>
            <p className="text-sm font-medium text-ink capitalize">{deployment.service}</p>
          </div>
          <div>
            <p className="text-xs text-stone">Status</p>
            <StatusBadge variant={statusVariant[deployment.status] || 'default'} dot>
              {deployment.status}
            </StatusBadge>
          </div>
          <div>
            <p className="text-xs text-stone">Version</p>
            <p className="text-sm font-mono text-ink">{deployment.version}</p>
          </div>
          <div>
            <p className="text-xs text-stone">Branch</p>
            <p className="text-sm font-mono text-ink">{deployment.branch}</p>
          </div>
          {deployment.commit && (
            <div>
              <p className="text-xs text-stone">Commit</p>
              <p className="text-sm font-mono text-ink">{deployment.commit.slice(0, 8)}</p>
            </div>
          )}
          <div>
            <p className="text-xs text-stone">Started</p>
            <p className="text-sm text-ink">{formatDateTime(deployment.startedAt)}</p>
          </div>
          {deployment.completedAt && (
            <div>
              <p className="text-xs text-stone">Completed</p>
              <p className="text-sm text-ink">{formatDateTime(deployment.completedAt)}</p>
            </div>
          )}
          {deployment.triggeredBy && (
            <div>
              <p className="text-xs text-stone">Triggered By</p>
              <p className="text-sm text-ink">{deployment.triggeredBy}</p>
            </div>
          )}
        </div>

        {/* Build Logs */}
        {(logs?.data || deployment.logs) && (
          <>
            <Separator className="bg-whisper" />
            <div>
              <p className="text-xs font-semibold text-stone mb-2">Build Logs</p>
              <ScrollArea className="h-64">
                <pre className="text-xs font-mono bg-ink text-success rounded-lg p-4 whitespace-pre-wrap">
                  {logs?.data || deployment.logs || 'No logs available'}
                </pre>
              </ScrollArea>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
