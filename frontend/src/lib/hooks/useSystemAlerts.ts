import { useEffect } from 'react';
import { toast } from 'sonner';
import { wsClient } from '@/lib/websocket';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';

interface SystemAlert {
  type: string;
  message: string;
  details?: string;
  timestamp?: string;
}

export function useSystemAlerts() {
  const { currentWorkspace } = useWorkspaceStore();

  useEffect(() => {
    // Only listen if we have a workspace
    if (!currentWorkspace?.id) return;

    const handleSystemAlert = (alert: SystemAlert) => {
      console.log('🚨 System alert received:', alert);
      
      if (alert.type === 'quota_exhausted') {
        toast.error('System Busy (High Traffic)', {
          description: alert.message || 'We are experiencing high demand. Please try again in 15 minutes.',
          duration: 8000,
          action: {
            label: 'Retry later',
            onClick: () => console.log('User acknowledged quota alert'),
          },
        });
      } else {
        // Generic system alert
        toast.info('System Alert', {
          description: alert.message,
          duration: 5000,
        });
      }
    };

    // Subscribe to system_alert events
    wsClient.on('system_alert', handleSystemAlert);

    return () => {
      wsClient.off('system_alert', handleSystemAlert);
    };
  }, [currentWorkspace?.id]);
}
