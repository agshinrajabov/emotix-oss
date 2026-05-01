'use client';

import { io, Socket } from 'socket.io-client';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:3001';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(WS_URL, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      autoConnect: false,
      withCredentials: true,
    });
  }
  return socket;
}

export function connectSocket(): Socket {
  const s = getSocket();
  if (!s.connected) {
    s.connect();
  }
  return s;
}

export function disconnectSocket(): void {
  if (socket?.connected) {
    socket.disconnect();
  }
}

export function joinAdminChannels(): void {
  const s = getSocket();
  s.emit('join:admin');
}

export type SystemMetrics = {
  cpuUsage: number;
  memoryUsage: number;
  activeConnections: number;
  requestsPerMinute: number;
  errorRate: number;
  avgResponseTime: number;
};

export type ActiveUser = {
  userId: string;
  email: string;
  name?: string;
  currentSessionId?: string;
  currentAction?: string;
  connectedAt: string;
};

export type ChatActivityEvent = {
  type: 'session:started' | 'agent:responded' | 'deliverable:produced' | 'session:completed';
  sessionId: string;
  sessionTitle: string;
  userId: string;
  userEmail: string;
  agentName?: string;
  deliverableType?: string;
  timestamp: string;
};
