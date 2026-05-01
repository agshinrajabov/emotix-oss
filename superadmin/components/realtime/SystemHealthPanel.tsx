'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import type { SystemMetrics } from '@/lib/services/websocket';
import { Cpu, HardDrive, Wifi, Zap, AlertTriangle, Clock } from 'lucide-react';

function getHealthColor(value: number, thresholds: { yellow: number; red: number }) {
  if (value >= thresholds.red) return 'text-error';
  if (value >= thresholds.yellow) return 'text-warning';
  return 'text-success';
}

function getProgressColor(value: number, thresholds: { yellow: number; red: number }) {
  if (value >= thresholds.red) return '[&>div]:bg-error';
  if (value >= thresholds.yellow) return '[&>div]:bg-warning';
  return '[&>div]:bg-success';
}

interface HealthMetricProps {
  label: string;
  value: number;
  unit: string;
  icon: React.ElementType;
  thresholds: { yellow: number; red: number };
  showProgress?: boolean;
}

function HealthMetric({ label, value, unit, icon: Icon, thresholds, showProgress = false }: HealthMetricProps) {
  const color = getHealthColor(value, thresholds);
  const progressColor = getProgressColor(value, thresholds);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon size={16} className="text-stone" />
          <span className="text-sm text-stone">{label}</span>
        </div>
        <span className={cn('text-sm font-semibold', color)}>
          {typeof value === 'number' ? value.toFixed(1) : value}{unit}
        </span>
      </div>
      {showProgress && (
        <Progress value={Math.min(value, 100)} className={cn('h-2', progressColor)} />
      )}
    </div>
  );
}

interface SystemHealthPanelProps {
  metrics: SystemMetrics | null;
}

export function SystemHealthPanel({ metrics }: SystemHealthPanelProps) {
  if (!metrics) {
    return (
      <Card className="border-whisper">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-ink">System Health</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-stone">Waiting for metrics...</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-whisper">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold text-ink">System Health</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <HealthMetric
          label="CPU Usage"
          value={metrics.cpuUsage}
          unit="%"
          icon={Cpu}
          thresholds={{ yellow: 70, red: 90 }}
          showProgress
        />
        <HealthMetric
          label="Memory Usage"
          value={metrics.memoryUsage}
          unit="%"
          icon={HardDrive}
          thresholds={{ yellow: 75, red: 90 }}
          showProgress
        />
        <HealthMetric
          label="Active Connections"
          value={metrics.activeConnections}
          unit=""
          icon={Wifi}
          thresholds={{ yellow: 500, red: 1000 }}
        />
        <HealthMetric
          label="Requests/min"
          value={metrics.requestsPerMinute}
          unit=""
          icon={Zap}
          thresholds={{ yellow: 1000, red: 5000 }}
        />
        <HealthMetric
          label="Error Rate"
          value={metrics.errorRate}
          unit="%"
          icon={AlertTriangle}
          thresholds={{ yellow: 1, red: 5 }}
          showProgress
        />
        <HealthMetric
          label="Avg Response"
          value={metrics.avgResponseTime}
          unit="ms"
          icon={Clock}
          thresholds={{ yellow: 500, red: 1000 }}
        />
      </CardContent>
    </Card>
  );
}
