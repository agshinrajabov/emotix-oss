import { io, Socket } from 'socket.io-client';
import { useEffect, useState } from 'react';

class WebSocketClient {
  private socket: Socket | null = null;
  private listeners: Map<string, Set<(...args: any[]) => void>> = new Map();
  private joinedWorkspaces: Set<string> = new Set(); // Track which workspaces we've joined

  connect(token: string) {
    if (this.socket?.connected) return;

    // Validate WS_URL
    if (!process.env.NEXT_PUBLIC_WS_URL && process.env.NODE_ENV === 'production') {
      console.error('❌ NEXT_PUBLIC_WS_URL is required in production!');
      return;
    }

    const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:3001';

    this.socket = io(WS_URL, {
      auth: { token },
      transports: ['websocket', 'polling'], // Fallback to polling if websocket fails
      reconnection: true,
      reconnectionAttempts: Infinity, // Keep trying forever
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000, // Max 5s between attempts
      timeout: 20000, // Connection timeout
    });

    // Reserved events (connect/disconnect) are NOT captured by onAny —
    // we must explicitly forward them to the listeners map.
    this.socket.on('connect', () => {
      // Rejoin all workspaces on reconnect
      this.joinedWorkspaces.forEach(workspaceId => {
        this.emit('join_workspace', workspaceId);
      });
      // Forward to listeners (onAny doesn't catch reserved events)
      const handlers = this.listeners.get('connect');
      if (handlers) {
        handlers.forEach((handler) => handler());
      }
    });

    this.socket.on('disconnect', () => {
      // Forward to listeners (onAny doesn't catch reserved events)
      const handlers = this.listeners.get('disconnect');
      if (handlers) {
        handlers.forEach((handler) => handler());
      }
    });

    this.socket.on('connect_error', (error) => {
      console.error('WebSocket connection error:', error);
    });

    // T005: Handle server-emitted errors (previously silently dropped)
    this.socket.on('error', (error) => {
      console.error('WebSocket error:', error);
      const handlers = this.listeners.get('error');
      if (handlers) {
        handlers.forEach((handler) => handler(error));
      }
    });

    // Forward all events to registered listeners
    this.socket.onAny((event, ...args) => {
      const handlers = this.listeners.get(event);
      if (handlers) {
        handlers.forEach((handler) => handler(...args));
      }
    });
  }

  on(event: string, handler: (...args: any[]) => void) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler);
  }

  off(event: string, handler: (...args: any[]) => void) {
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.delete(handler);
    }
  }

  emit(event: string, ...args: any[]) {
    this.socket?.emit(event, ...args);
  }

  disconnect() {
    this.socket?.disconnect();
    this.socket = null;
    // T007: Don't clear listeners — they belong to components that will
    // re-subscribe on reconnect. Clearing kills the singleton's state.
  }

  joinWorkspace(workspaceId: string) {
    this.joinedWorkspaces.add(workspaceId);
    this.emit('join_workspace', workspaceId);
  }

  leaveWorkspace(workspaceId: string) {
    this.joinedWorkspaces.delete(workspaceId);
    this.emit('leave_workspace', workspaceId);
  }

  updateAgentPosition(agentId: string, position: any) {
    this.emit('update_agent_position', { agentId, position });
  }

  isConnected(): boolean {
    return this.socket?.connected || false;
  }

  getSocket(): Socket | null {
    return this.socket;
  }
}

export const wsClient = new WebSocketClient();

/**
 * React hook to use WebSocket client
 * Returns the socket instance for direct event handling
 */
export function useSocket(): Socket | null {
  const [socket, setSocket] = useState<Socket | null>(wsClient.getSocket());

  useEffect(() => {
    // Update socket state when connection changes
    const checkConnection = () => {
      setSocket(wsClient.getSocket());
    };

    // Check periodically for connection changes
    const interval = setInterval(checkConnection, 1000);

    return () => clearInterval(interval);
  }, []);

  return socket;
}
