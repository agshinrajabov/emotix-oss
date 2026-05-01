'use client';

import { useState, useEffect, useRef } from 'react';
import {
  connectSocket,
  disconnectSocket,
  joinAdminChannels,
  type SystemMetrics,
  type ActiveUser,
  type ChatActivityEvent,
} from '@/lib/services/websocket';

interface RealtimeData {
  activeUsers: ActiveUser[];
  systemMetrics: SystemMetrics | null;
  recentChatActivity: ChatActivityEvent[];
  connectionStatus: 'connected' | 'disconnected' | 'connecting';
}

export function useRealtimeData(): RealtimeData {
  const [activeUsers, setActiveUsers] = useState<ActiveUser[]>([]);
  const [systemMetrics, setSystemMetrics] = useState<SystemMetrics | null>(null);
  const [recentChatActivity, setRecentChatActivity] = useState<ChatActivityEvent[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<RealtimeData['connectionStatus']>('disconnected');
  const maxEvents = useRef(50);

  useEffect(() => {
    setConnectionStatus('connecting');
    const socket = connectSocket();

    socket.on('connect', () => {
      setConnectionStatus('connected');
      joinAdminChannels();
    });

    socket.on('disconnect', () => {
      setConnectionStatus('disconnected');
    });

    socket.on('connect_error', () => {
      setConnectionStatus('disconnected');
    });

    socket.on('admin:users-online', (data: ActiveUser[]) => {
      setActiveUsers(data);
    });

    socket.on('admin:system-health', (data: SystemMetrics) => {
      setSystemMetrics(data);
    });

    socket.on('admin:chat-activity', (event: ChatActivityEvent) => {
      setRecentChatActivity((prev) => {
        const updated = [event, ...prev];
        return updated.slice(0, maxEvents.current);
      });
    });

    return () => {
      socket.off('admin:users-online');
      socket.off('admin:system-health');
      socket.off('admin:chat-activity');
      disconnectSocket();
    };
  }, []);

  return { activeUsers, systemMetrics, recentChatActivity, connectionStatus };
}
