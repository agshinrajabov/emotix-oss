'use client';

import { useRealtimeData } from '@/hooks/useRealtimeData';
import { PageHeader, StatsCard } from '@/components/shared';
import { SystemHealthPanel } from '@/components/realtime/SystemHealthPanel';
import { ActiveUsersPanel } from '@/components/realtime/ActiveUsersPanel';
import { ChatActivityPanel } from '@/components/realtime/ChatActivityPanel';
import { Users, Activity, Wifi } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function RealtimePage() {
  const { activeUsers, systemMetrics, recentChatActivity, connectionStatus } = useRealtimeData();

  return (
    <div>
      <PageHeader
        title="Real-time Monitor"
        description="Live system metrics, active users, and chat activity"
        actions={
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium',
                connectionStatus === 'connected' && 'bg-success-bg text-success',
                connectionStatus === 'connecting' && 'bg-warning-bg text-warning',
                connectionStatus === 'disconnected' && 'bg-error-bg text-error'
              )}
            >
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  connectionStatus === 'connected' && 'bg-success animate-pulse',
                  connectionStatus === 'connecting' && 'bg-warning animate-pulse',
                  connectionStatus === 'disconnected' && 'bg-error'
                )}
              />
              {connectionStatus === 'connected'
                ? 'Live'
                : connectionStatus === 'connecting'
                  ? 'Connecting...'
                  : 'Disconnected'}
            </span>
          </div>
        }
      />

      {/* Stats Row */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatsCard
          title="Active Users"
          value={activeUsers.length}
          icon={Users}
          variant="accent"
        />
        <StatsCard
          title="Requests/min"
          value={systemMetrics?.requestsPerMinute?.toFixed(0) || '—'}
          icon={Activity}
          variant="success"
        />
        <StatsCard
          title="Connections"
          value={systemMetrics?.activeConnections || '—'}
          icon={Wifi}
          variant="default"
        />
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <SystemHealthPanel metrics={systemMetrics} />
        <ActiveUsersPanel users={activeUsers} />
        <ChatActivityPanel events={recentChatActivity} />
      </div>
    </div>
  );
}
