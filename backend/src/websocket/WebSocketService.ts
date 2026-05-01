import { Server as HTTPServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { streamingService, StreamEvent } from '../services/streaming'; // 🎯 Real-time progress events

let io: SocketIOServer | null = null;

// ============================================================================
// Admin Room Types & State (024-superadmin-overhaul)
// ============================================================================

export interface AdminChatActivityEvent {
  type: 'session:started' | 'agent:responded' | 'deliverable:produced' | 'session:completed';
  sessionId: string;
  sessionTitle: string;
  userId: string;
  userEmail: string;
  agentName?: string;
  deliverableType?: string;
  timestamp: string;
}

export interface AdminActiveUser {
  userId: string;
  email: string;
  name?: string;
  currentSessionId?: string;
  connectedAt: string;
}

// Track connected users for the admin:users-online broadcast
const connectedUsers = new Map<string, AdminActiveUser>();

/**
 * 🔧 PROFESSIONAL: Event Queue for Pre-Initialization Events
 * 
 * When WebSocket isn't ready yet (e.g., during startup), events are queued
 * and automatically flushed once the server initializes.
 * 
 * Features:
 * - Max queue size to prevent memory issues
 * - Event expiration (stale events are discarded)
 * - Automatic flush on initialization
 */
interface QueuedEvent {
  workspaceId: string;
  event: string;
  data: any;
  timestamp: number;
}

const EVENT_QUEUE: QueuedEvent[] = [];
const MAX_QUEUE_SIZE = 500; // 🔧 FIX: Increased from 100 to handle workflow bursts
const EVENT_TTL_MS = 10000; // 🔧 FIX: Reduced from 30s - stale events aren't useful anyway


/**
 * Queue an event for later emission (when WebSocket isn't ready)
 */
const queueEvent = (workspaceId: string, event: string, data: any): void => {
  // Don't queue if already at max
  if (EVENT_QUEUE.length >= MAX_QUEUE_SIZE) {
    logger.warn('⚠️ Event queue full, dropping oldest event', {
      queueSize: EVENT_QUEUE.length,
      droppedEvent: EVENT_QUEUE[0]?.event,
    });
    EVENT_QUEUE.shift(); // Remove oldest
  }

  EVENT_QUEUE.push({
    workspaceId,
    event,
    data,
    timestamp: Date.now(),
  });

  logger.debug('📥 Event queued for later emission', {
    workspaceId,
    event,
    queueSize: EVENT_QUEUE.length,
  });
};

/**
 * Flush queued events (called after WebSocket initializes)
 */
const flushEventQueue = (): void => {
  if (!io || EVENT_QUEUE.length === 0) return;

  const now = Date.now();
  let emitted = 0;
  let expired = 0;

  while (EVENT_QUEUE.length > 0) {
    const event = EVENT_QUEUE.shift()!;
    
    // Check if event is still fresh
    if (now - event.timestamp > EVENT_TTL_MS) {
      expired++;
      continue;
    }

    // Emit the queued event
    const room = `workspace:${event.workspaceId}`;
    io.to(room).emit(event.event, event.data);
    emitted++;
  }

  if (emitted > 0 || expired > 0) {
    logger.info('📤 Flushed event queue after WebSocket init', {
      emitted,
      expired,
    });
  }
};

/**
 * Initialize WebSocket server
 */
export const initializeWebSocket = (server: HTTPServer): SocketIOServer => {
  io = new SocketIOServer(server, {
    cors: {
      origin: config.cors.origin,
      credentials: true,
    },
  });

  // Authentication middleware
  // Accepts token from: (1) handshake.auth.token (frontend app), OR (2) superadmin_token cookie (superadmin app)
  io.use(async (socket: Socket, next) => {
    let token: string | undefined = socket.handshake.auth.token;

    // Fallback: extract from superadmin_token httpOnly cookie
    if (!token) {
      const cookieHeader = socket.handshake.headers.cookie ?? '';
      const match = cookieHeader.match(/(?:^|;\s*)superadmin_token=([^;]+)/);
      if (match) token = decodeURIComponent(match[1]);
    }

    if (!token) {
      return next(new Error('Authentication error'));
    }

    try {
      const decoded = jwt.verify(token, config.jwt.secret) as { userId: string; type?: string };

      // Reject refresh tokens
      if (decoded.type && decoded.type !== 'access') {
        return next(new Error('Authentication error'));
      }

      // Check token blacklist (logout)
      const { TokenBlacklistService } = require('../services/TokenBlacklistService');
      const isBlacklisted = await TokenBlacklistService.isBlacklisted(token);
      if (isBlacklisted) {
        return next(new Error('Token revoked'));
      }

      socket.data.userId = decoded.userId;
      next();
    } catch (error) {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', async (socket: Socket) => {
    logger.info('Client connected', { socketId: socket.id });

    // Auto-join user-specific room for per-user events (e.g., credit updates)
    if (socket.data.userId) {
      await socket.join(`user:${socket.data.userId}`);
    }

    // Track connected user for admin:users-online
    try {
      const { User } = require('../models/User');
      const { AppDataSource } = require('../config/database');
      const userRepo = AppDataSource.getRepository(User);
      const user = await userRepo.findOne({
        where: { id: socket.data.userId },
        select: ['id', 'email', 'name'],
      });
      if (user) {
        connectedUsers.set(socket.id, {
          userId: user.id,
          email: user.email,
          name: user.name ?? undefined,
          connectedAt: new Date().toISOString(),
        });
        broadcastUsersOnline();
      }
    } catch (_err) {
      // Non-critical: user tracking failed, continue
    }

    // Admin room join handler (024-superadmin-overhaul)
    socket.on('join:admin', async () => {
      try {
        const { User } = require('../models/User');
        const { AppDataSource } = require('../config/database');
        const userRepo = AppDataSource.getRepository(User);
        const user = await userRepo.findOne({
          where: { id: socket.data.userId },
          select: ['id', 'isSuperAdmin'],
        });
        if (!user?.isSuperAdmin) {
          socket.emit('admin:error', { message: 'Access denied' });
          logger.warn('Admin room join denied — not superadmin', { userId: socket.data.userId });
          return;
        }
        await socket.join('admin:room');
        socket.emit('admin:joined', { status: 'connected', joinedAt: new Date().toISOString() });
        broadcastUsersOnline();
        logger.info('Admin socket joined admin:room', { userId: socket.data.userId, socketId: socket.id });
      } catch (err) {
        logger.error('Admin room join error', { error: err instanceof Error ? err.message : String(err) });
        socket.emit('admin:error', { message: 'Internal error joining admin room' });
      }
    });

    // T019: Per-socket rate limiting (max 60 events/min)
    const rateLimitWindow = 60_000;
    const rateLimitMax = 60;
    let eventTimestamps: number[] = [];

    socket.use(([event, ..._args], next) => {
      // Skip internal/reserved events
      if (event === 'connect' || event === 'disconnect') return next();

      const now = Date.now();
      eventTimestamps = eventTimestamps.filter(ts => now - ts < rateLimitWindow);
      eventTimestamps.push(now);

      if (eventTimestamps.length > rateLimitMax) {
        logger.warn('WebSocket rate limit exceeded', {
          userId: socket.data.userId,
          event,
          count: eventTimestamps.length,
        });
        return next(new Error('Rate limit exceeded'));
      }
      next();
    });

    // Join workspace room (with ownership verification)
    socket.on('join_workspace', async (workspaceId: string) => {
      const roomName = `workspace:${workspaceId}`;
      const userId = socket.data.userId;

      try {
        const { Workspace } = require('../models/Workspace');
        const { AppDataSource } = require('../config/database');
        const workspaceRepo = AppDataSource.getRepository(Workspace);
        const workspace = await workspaceRepo.findOne({ where: { id: workspaceId } });

        if (!workspace || workspace.ownerId !== userId) {
          logger.warn('Unauthorized workspace join attempt', { userId, workspaceId });
          socket.emit('error', { message: 'Not authorized to join this workspace' });
          return;
        }
      } catch (error) {
        logger.error('Failed to verify workspace membership', {
          userId,
          workspaceId,
          error: error instanceof Error ? error.message : 'Unknown',
        });
        socket.emit('error', { message: 'Failed to verify workspace access' });
        return;
      }

      socket.join(roomName);

      // Verify the socket is actually in the room
      const rooms = Array.from(socket.rooms);
      const isInRoom = rooms.includes(roomName);

      logger.info('User joined workspace', {
        userId,
        workspaceId,
        socketId: socket.id,
        roomName,
        isInRoom,
        allRooms: rooms,
        roomSize: io?.sockets.adapter.rooms.get(roomName)?.size || 0,
      });
    });

    // Leave workspace room
    socket.on('leave_workspace', (workspaceId: string) => {
      const roomName = `workspace:${workspaceId}`;
      socket.leave(roomName);
      
      // Clean up any room-specific listeners
      socket.removeAllListeners(`update_agent_position_${workspaceId}`);
      
      logger.info('User left workspace and cleaned up listeners', { 
        userId: socket.data.userId, 
        workspaceId 
      });
    });

    // Update agent position — scoped to the user's workspace rooms only
    socket.on('update_agent_position', (data: unknown) => {
      // T018: Validate incoming WS payload
      const { agentPositionSchema } = require('../schemas/superadmin.schemas');
      const parsed = agentPositionSchema.safeParse(data);
      if (!parsed.success) {
        logger.warn('Invalid update_agent_position payload', { errors: parsed.error.issues });
        return;
      }
      // Get workspace rooms this socket has joined
      const rooms = Array.from(socket.rooms).filter(r => r.startsWith('workspace:'));
      for (const room of rooms) {
        socket.to(room).emit('agent_positioned', parsed.data);
      }
    });

    socket.on('disconnect', () => {
      const rooms = Array.from(socket.rooms);
      logger.info('Client disconnected', {
        socketId: socket.id,
        userId: socket.data.userId,
        roomsLeft: rooms.filter(r => r !== socket.id),
      });
      // Remove from connected users map and notify admins
      connectedUsers.delete(socket.id);
      broadcastUsersOnline();
    });
    
    // Rejoin workspace on reconnect (Socket.IO v4+)
    socket.on('reconnect', () => {
      logger.info('Client reconnected', { 
        socketId: socket.id,
        userId: socket.data.userId,
      });
      // Note: Socket.IO automatically rejoins rooms on reconnect in v4+, 
      // but we'll log to verify
    });
  });

  logger.info('WebSocket server initialized');
  
  // 🔧 PROFESSIONAL: Flush any events that were queued before initialization
  flushEventQueue();
  
  // 🎯 STREAMING BRIDGE: Forward StreamingService events to WebSocket
  // This connects the in-process streaming to real-time WebSocket delivery
  streamingService.on('stream', ({ taskId, event }: { taskId: string; event: StreamEvent }) => {
    // Find workspace for this task (stored in session context)
    const session = streamingService.getSession(taskId);
    if (!session?.context?.connectionId) {
      // Fallback: emit to all connected clients with this taskId
      io?.emit(`stream:${taskId}`, event);
      return;
    }
    
    // Emit to specific workspace if known
    const workspaceRoom = `workspace:${session.context.connectionId}`;
    io?.to(workspaceRoom).emit('generation_progress', {
      taskId,
      event,
    });
    
    logger.debug('📡 Streaming event forwarded to WebSocket', {
      taskId,
      eventType: event.type,
    });
  });
  
  logger.info('📡 StreamingService bridge connected');
  
  return io;
};

/**
 * Get the Socket.IO instance
 */
export const getIO = (): SocketIOServer => {
  if (!io) {
    throw new Error('Socket.io not initialized');
  }
  return io;
};

/**
 * Check if WebSocket server is initialized
 */
export const isWebSocketReady = (): boolean => {
  return io !== null;
};

/**
 * Emit event to specific workspace
 */
export const emitToWorkspace = (workspaceId: string, event: string, data: any): void => {
  if (io) {
    const room = `workspace:${workspaceId}`;
    const socketsInRoom = io.sockets.adapter.rooms.get(room);
    const socketCount = socketsInRoom ? socketsInRoom.size : 0;
    
    // Get actual socket IDs in the room for debugging
    const socketIds = socketsInRoom ? Array.from(socketsInRoom) : [];
    
    logger.info('📨 [emitToWorkspace] Emitting to room', {
      workspaceId,
      room,
      event,
      socketCount,
      socketIds: socketIds.slice(0, 5), // Log first 5 socket IDs
      hasData: !!data,
      dataPreview: event === 'task_progress' ? {
        taskId: data?.taskId,
        stage: data?.progress?.stage,
        message: data?.progress?.message?.substring(0, 50),
      } : undefined,
    });
    
    io.to(room).emit(event, data);
    
    // Verify emission by checking if sockets received it (for task_progress events)
    if (event === 'task_progress' && socketCount > 0) {
      logger.info('✅ [emitToWorkspace] Event emitted to room', {
        workspaceId,
        room,
        event,
        socketCount,
        socketIds: socketIds.slice(0, 5),
      });
    } else if (event === 'task_progress' && socketCount === 0) {
      logger.warn('⚠️ [emitToWorkspace] Event emitted but no sockets in room', {
        workspaceId,
        room,
        event,
        allRooms: Array.from(io.sockets.adapter.rooms.keys()).filter(r => r.startsWith('workspace:')).slice(0, 10),
      });
    }
  } else {
    // 🔧 PROFESSIONAL: Queue event for later instead of dropping it
    queueEvent(workspaceId, event, data);
    logger.debug('📥 [emitToWorkspace] Event queued - io not initialized', {
      workspaceId,
      event,
      queueSize: EVENT_QUEUE.length,
    });
  }
};

/**
 * Emit event to a specific user (all their connected sockets)
 */
export const emitToUser = (userId: string, event: string, data: any): void => {
  if (io) {
    io.to(`user:${userId}`).emit(event, data);
  }
};

/**
 * Emit event to all connected clients
 */
export const emitToAll = (event: string, data: any): void => {
  if (io) {
    io.emit(event, data);
  }
};

// ============================================================================
// Admin Room Broadcast Helpers (024-superadmin-overhaul)
// ============================================================================

/**
 * Broadcast a chat activity event to all connected admin sockets.
 */
export const broadcastAdminChatActivity = (event: AdminChatActivityEvent): void => {
  if (io) {
    io.to('admin:room').emit('admin:chat-activity', event);
    logger.info('Admin chat activity emitted', { type: event.type, sessionId: event.sessionId });
  }
};

/**
 * Broadcast the current list of online users to all admin sockets.
 */
export const broadcastUsersOnline = (): void => {
  if (io) {
    const users = Array.from(connectedUsers.values());
    io.to('admin:room').emit('admin:users-online', users);
  }
};

/**
 * Emit analytics update to workspace
 */
export const emitAnalyticsUpdate = (workspaceId: string, metricType: string, data: any): void => {
  emitToWorkspace(workspaceId, 'analytics_update', {
    metricType,
    data,
    timestamp: new Date().toISOString(),
  });
};

/**
 * WebSocket Service class for organized event emission
 */
export class WebSocketService {
  /**
   * Emit task progress event to workspace
   */
  static emitTaskProgress(workspaceId: string, data: {
    taskId: string;
    agentId?: string;
    agentName?: string;
    progress: {
      stage: string;
      message: string;
      percent?: number;
      percentage?: number;
      current?: number;
      total?: number;
      toolName?: string;
      deliverableCount?: number;
      deliverableType?: string;
      deliverablesCreated?: number;
      type?: 'info' | 'success' | 'warning' | 'error';
    };
  }): void {
    try {
      // Normalize percentage field (some code uses 'percent', some uses 'percentage')
      const progress = {
        ...data.progress,
        percentage: data.progress.percentage ?? data.progress.percent ?? 0,
      };
      delete (progress as any).percent; // Remove 'percent' if it exists
      
      const eventData = {
        taskId: data.taskId,
        agentId: data.agentId,
        agentName: data.agentName,
        progress,
      };
      
      logger.info('📡 [WebSocketService] Emitting task_progress event', {
        workspaceId,
        taskId: data.taskId,
        stage: progress.stage,
        message: progress.message,
        percentage: progress.percentage,
        hasIO: !!io,
        eventName: 'task_progress',
      });
      
      if (!io) {
        // 🔧 PROFESSIONAL: Queue event for later instead of dropping it
        queueEvent(workspaceId, 'task_progress', eventData);
        logger.warn('⚠️ WebSocket not ready - event queued for later emission', {
          workspaceId,
          taskId: data.taskId,
          queueSize: EVENT_QUEUE.length,
        });
        return;
      }
      
      // Log the actual event data being emitted
      logger.info('📤 [WebSocketService] Sending event to workspace room', {
        workspaceId,
        room: `workspace:${workspaceId}`,
        event: 'task_progress',
        taskId: data.taskId,
        eventDataKeys: Object.keys(eventData),
      });
      
      emitToWorkspace(workspaceId, 'task_progress', eventData);
      
      logger.info('✅ [WebSocketService] task_progress event emitted successfully', {
        workspaceId,
        taskId: data.taskId,
      });
    } catch (error) {
      logger.error('❌ Error emitting task_progress event', {
        workspaceId,
        taskId: data.taskId,
        error: error instanceof Error ? error.message : 'Unknown',
        stack: error instanceof Error ? error.stack : undefined,
      });
    }
  }

  /**
   * ✨ NEW: Emit human input request when AI confidence is low
   * This allows agents to ask users for clarification inline during task execution
   */
  static emitHumanInputRequest(workspaceId: string, data: {
    taskId: string;
    requestId: string;
    agentName?: string;
    question: string;
    choices?: string[];
    allowFreeText?: boolean;
    context?: string;
    confidence?: number;
    timeout?: number;
  }): void {
    try {
      const eventData = {
        taskId: data.taskId,
        requestId: data.requestId,
        agentName: data.agentName || 'AI Agent',
        question: data.question,
        choices: data.choices || [],
        allowFreeText: data.allowFreeText !== false,
        context: data.context,
        confidence: data.confidence,
        timeout: data.timeout,
        timestamp: new Date().toISOString(),
      };

      logger.info('🙋 [WebSocketService] Emitting human_input_request', {
        workspaceId,
        taskId: data.taskId,
        requestId: data.requestId,
        question: data.question.substring(0, 100),
      });

      emitToWorkspace(workspaceId, 'human_input_request', eventData);
    } catch (error) {
      logger.error('❌ Error emitting human_input_request', { error });
    }
  }

  /**
   * ✨ NEW: Emit when human input is received (for UI updates)
   */
  static emitHumanInputReceived(workspaceId: string, data: {
    taskId: string;
    requestId: string;
    response: string;
  }): void {
    try {
      emitToWorkspace(workspaceId, 'human_input_received', {
        ...data,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('❌ Error emitting human_input_received', { error });
    }
  }
}

