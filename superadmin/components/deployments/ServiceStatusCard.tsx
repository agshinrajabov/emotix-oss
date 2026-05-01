'use client';

import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { ServiceStatus } from '@/types';

const statusColors = {
  healthy: 'bg-success',
  degraded: 'bg-warning',
  down: 'bg-error',
};

const statusLabels = {
  healthy: 'Healthy',
  degraded: 'Degraded',
  down: 'Down',
};

interface ServiceStatusCardProps {
  service: ServiceStatus;
}

export function ServiceStatusCard({ service }: ServiceStatusCardProps) {
  const uptimeHours = Math.floor(service.uptime / 3600);
  const uptimeDays = Math.floor(uptimeHours / 24);

  return (
    <Card className="border-whisper">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-ink capitalize">{service.service}</h3>
          <div className="flex items-center gap-1.5">
            <span className={cn('h-2.5 w-2.5 rounded-full', statusColors[service.status])} />
            <span className={cn(
              'text-xs font-medium',
              service.status === 'healthy' && 'text-success',
              service.status === 'degraded' && 'text-warning',
              service.status === 'down' && 'text-error',
            )}>
              {statusLabels[service.status]}
            </span>
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-stone">Version</span>
            <span className="text-xs font-mono text-ink">{service.version}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-stone">Uptime</span>
            <span className="text-xs text-ink">
              {uptimeDays > 0 ? `${uptimeDays}d ${uptimeHours % 24}h` : `${uptimeHours}h`}
            </span>
          </div>
          {service.lastDeployAt && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-stone">Last Deploy</span>
              <span className="text-xs text-ink">
                {new Date(service.lastDeployAt).toLocaleDateString()}
              </span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
