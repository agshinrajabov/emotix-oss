/**
 * StreamingService - Real-time Progress Updates for Generation
 * 
 * Provides event-based streaming for long-running generation tasks.
 * Supports multiple listeners per task with filtering options.
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { EventEmitter } from 'events';
import { logger } from '../../config/logger';
import {
  StreamEvent,
  StreamSession,
  StreamListener,
  StreamListenerOptions,
  GENERATION_STAGES,
  GenerationStage,
} from './types';

// =============================================================================
// SERVICE INTERFACE
// =============================================================================

interface IStreamingService {
  // Session management
  createSession(taskId: string): StreamSession;
  getSession(taskId: string): StreamSession | undefined;
  endSession(taskId: string): void;
  
  // Event emission
  emitProgress(taskId: string, percent: number, message: string, stage?: string): void;
  emitSectionStart(taskId: string, section: string, index: number, total: number): void;
  emitSectionComplete(taskId: string, section: string, duration: number, content?: any): void;
  emitComplete(taskId: string, deliverableId?: string, qualityScore?: number): void;
  emitError(taskId: string, message: string, code?: string, recoverable?: boolean): void;
  emitToken(taskId: string, content: string, section?: string): void;
  
  // Listeners
  subscribe(taskId: string, listenerId: string, listener: StreamListener, options?: StreamListenerOptions): void;
  unsubscribe(taskId: string, listenerId: string): void;
}

// =============================================================================
// STREAMING SERVICE
// =============================================================================

class StreamingServiceImpl extends EventEmitter implements IStreamingService {
  private sessions: Map<string, StreamSession> = new Map();

  constructor() {
    super();
    this.setMaxListeners(100); // Allow many concurrent sessions
    logger.info('📡 StreamingService initialized');
  }

  // ===========================================================================
  // SESSION MANAGEMENT
  // ===========================================================================

  /**
   * Create a new streaming session for a task
   */
  createSession(taskId: string): StreamSession {
    if (this.sessions.has(taskId)) {
      logger.debug('📡 Reusing existing session', { taskId });
      return this.sessions.get(taskId)!;
    }

    const session: StreamSession = {
      taskId,
      listeners: new Map(),
      context: {
        taskId,
        startTime: new Date(),
        sectionIndex: 0,
        totalSections: 0,
      },
      isActive: true,
    };

    this.sessions.set(taskId, session);
    logger.debug('📡 Streaming session created', { taskId });
    
    return session;
  }

  /**
   * Get an existing session
   */
  getSession(taskId: string): StreamSession | undefined {
    return this.sessions.get(taskId);
  }

  /**
   * End a streaming session
   */
  endSession(taskId: string): void {
    const session = this.sessions.get(taskId);
    if (session) {
      session.isActive = false;
      this.sessions.delete(taskId);
      logger.debug('📡 Streaming session ended', { taskId });
    }
  }

  // ===========================================================================
  // EVENT EMISSION
  // ===========================================================================

  /**
   * Emit a progress update
   */
  emitProgress(taskId: string, percent: number, message: string, stage?: string): void {
    this.emitEvent(taskId, {
      type: 'progress',
      percent: Math.max(0, Math.min(100, percent)),
      message,
      stage,
    });
  }

  /**
   * Emit section start
   */
  emitSectionStart(taskId: string, section: string, index: number, total: number): void {
    const session = this.sessions.get(taskId);
    if (session) {
      session.context.currentSection = section;
      session.context.sectionIndex = index;
      session.context.totalSections = total;
    }

    this.emitEvent(taskId, {
      type: 'section_start',
      section,
      index,
      total,
    });
  }

  /**
   * Emit section complete
   */
  emitSectionComplete(taskId: string, section: string, duration: number, content?: any): void {
    this.emitEvent(taskId, {
      type: 'section_complete',
      section,
      duration,
      content,
    });
  }

  /**
   * Emit generation complete
   */
  emitComplete(taskId: string, deliverableId?: string, qualityScore?: number): void {
    const session = this.sessions.get(taskId);
    const totalDuration = session 
      ? Date.now() - session.context.startTime.getTime()
      : 0;

    this.emitEvent(taskId, {
      type: 'complete',
      deliverableId,
      totalDuration,
      qualityScore,
    });

    // End session after complete
    this.endSession(taskId);
  }

  /**
   * Emit error
   */
  emitError(taskId: string, message: string, code?: string, recoverable = false): void {
    this.emitEvent(taskId, {
      type: 'error',
      message,
      code,
      recoverable,
    });
  }

  /**
   * Emit token (for streaming text)
   */
  emitToken(taskId: string, content: string, section?: string): void {
    this.emitEvent(taskId, {
      type: 'token',
      content,
      section,
    });
  }

  // ===========================================================================
  // LISTENER MANAGEMENT
  // ===========================================================================

  /**
   * Subscribe to task events
   */
  subscribe(
    taskId: string,
    listenerId: string,
    listener: StreamListener,
    options: StreamListenerOptions = {}
  ): void {
    let session = this.sessions.get(taskId);
    
    if (!session) {
      session = this.createSession(taskId);
    }

    session.listeners.set(listenerId, { listener, options });
    logger.debug('📡 Listener subscribed', { taskId, listenerId });
  }

  /**
   * Unsubscribe from task events
   */
  unsubscribe(taskId: string, listenerId: string): void {
    const session = this.sessions.get(taskId);
    if (session) {
      session.listeners.delete(listenerId);
      logger.debug('📡 Listener unsubscribed', { taskId, listenerId });
    }
  }

  // ===========================================================================
  // HELPER METHODS
  // ===========================================================================

  /**
   * Emit event to all listeners
   */
  private emitEvent(taskId: string, event: StreamEvent): void {
    const session = this.sessions.get(taskId);
    
    if (!session || !session.isActive) {
      return;
    }

    // Emit to global event system (for WebSocket bridge)
    this.emit('stream', { taskId, event });

    // Emit to task-specific listeners
    for (const [listenerId, { listener, options }] of session.listeners) {
      // Check if listener wants this event type
      if (options.eventTypes && !options.eventTypes.includes(event.type)) {
        continue;
      }

      // Skip token events if not explicitly included
      if (event.type === 'token' && !options.includeTokens) {
        continue;
      }

      try {
        listener(event);
      } catch (error) {
        logger.error('❌ Listener error', {
          taskId,
          listenerId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  // ===========================================================================
  // CONVENIENCE METHODS
  // ===========================================================================

  /**
   * Helper to emit stage progress
   */
  emitStageProgress(taskId: string, stage: GenerationStage, stagePercent: number): void {
    const stageOrder = Object.values(GENERATION_STAGES);
    const stageIndex = stageOrder.indexOf(stage);
    const stageWeight = 100 / stageOrder.length;
    
    const overallPercent = (stageIndex * stageWeight) + (stagePercent * stageWeight / 100);
    
    this.emitProgress(taskId, overallPercent, `${stage}...`, stage);
  }

  /**
   * Get active session count
   */
  getActiveSessionCount(): number {
    return this.sessions.size;
  }

  /**
   * Get all active task IDs
   */
  getActiveTasks(): string[] {
    return Array.from(this.sessions.keys());
  }
}

// =============================================================================
// SINGLETON EXPORT
// =============================================================================

export const streamingService = new StreamingServiceImpl();
export { StreamingServiceImpl as StreamingService };
