import { redis } from '../config/redis';
import { logger } from '../config/logger';

/**
 * ✅ PRODUCTION: Task Checkpoint System
 * 
 * Enables tasks to:
 * - Save progress periodically (every N steps)
 * - Resume from last checkpoint after failure
 * - Return partial results if needed
 * - Track completion percentage
 * 
 * Use Cases:
 * - Survey crashes at response 45/60 → Resume from 45
 * - Interview times out at question 8/10 → Resume from 8
 * - Network failure → Auto-retry from checkpoint
 * - User cancellation → Save progress for later
 * 
 * Storage:
 * - Redis for fast access
 * - TTL: 24 hours (auto-cleanup)
 * - Key format: checkpoint:{taskId}:{toolName}
 */

export interface Checkpoint {
  taskId: string;
  toolName: string;
  userId: string;
  workspaceId: string;
  
  // Progress tracking
  step: string;                    // Current step (e.g., "generating_responses")
  progress: number;                // 0-100 percentage
  completedItems: number;          // Items completed so far
  totalItems: number;              // Total items to complete
  
  // Partial results
  partialResults: any;             // Accumulated results so far
  
  // Resume information
  nextAction: string;              // What to do next (e.g., "Continue from response 46")
  resumeData: any;                 // Data needed to resume (e.g., { personaIndex: 2, responseIndex: 5 })
  
  // Metadata
  createdAt: Date;
  updatedAt: Date;
  attemptCount: number;            // How many times we've tried
  lastError?: string;              // Last error if any
}

export interface PartialResultsOptions {
  minCompletionPercent: number;    // Minimum % to return partial results (e.g., 50)
  warningMessage: string;          // Message to show user
  recommendation: string;          // What user should do
}

export class TaskCheckpointService {
  private static readonly REDIS_KEY_PREFIX = 'checkpoint';
  private static readonly DEFAULT_TTL_HOURS = 24;
  private static readonly CHECKPOINT_INTERVAL = 5; // Save every 5 items
  
  /**
   * Save checkpoint for a task
   */
  static async saveCheckpoint(checkpoint: Checkpoint): Promise<void> {
    try {
      const key = this.getRedisKey(checkpoint.taskId, checkpoint.toolName);
      const data = {
        ...checkpoint,
        updatedAt: new Date(),
      };
      
      const ttlSeconds = this.DEFAULT_TTL_HOURS * 60 * 60;
      await redis.set(key, JSON.stringify(data), 'EX', ttlSeconds);
      
      logger.info('💾 Checkpoint saved', {
        taskId: checkpoint.taskId,
        toolName: checkpoint.toolName,
        step: checkpoint.step,
        progress: `${checkpoint.progress}%`,
        completed: `${checkpoint.completedItems}/${checkpoint.totalItems}`,
      });
    } catch (error) {
      logger.error('Failed to save checkpoint', {
        taskId: checkpoint.taskId,
        toolName: checkpoint.toolName,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      // Don't throw - checkpoint failure shouldn't break main flow
    }
  }
  
  /**
   * Load checkpoint for a task
   */
  static async loadCheckpoint(
    taskId: string,
    toolName: string
  ): Promise<Checkpoint | null> {
    try {
      const key = this.getRedisKey(taskId, toolName);
      const data = await redis.get(key);
      
      if (!data) {
        logger.debug('No checkpoint found', { taskId, toolName });
        return null;
      }
      
      const checkpoint = JSON.parse(data) as Checkpoint;
      checkpoint.createdAt = new Date(checkpoint.createdAt);
      checkpoint.updatedAt = new Date(checkpoint.updatedAt);
      
      logger.info('🔄 Checkpoint loaded', {
        taskId,
        toolName,
        step: checkpoint.step,
        progress: `${checkpoint.progress}%`,
        completed: `${checkpoint.completedItems}/${checkpoint.totalItems}`,
        age: `${Math.round((Date.now() - checkpoint.updatedAt.getTime()) / 1000)}s ago`,
      });
      
      return checkpoint;
    } catch (error) {
      logger.error('Failed to load checkpoint', {
        taskId,
        toolName,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return null;
    }
  }
  
  /**
   * Clear checkpoint after successful completion
   */
  static async clearCheckpoint(taskId: string, toolName: string): Promise<void> {
    try {
      const key = this.getRedisKey(taskId, toolName);
      await redis.del(key);
      
      logger.info('🧹 Checkpoint cleared', { taskId, toolName });
    } catch (error) {
      logger.error('Failed to clear checkpoint', {
        taskId,
        toolName,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      // Don't throw - cleanup failure is not critical
    }
  }
  
  /**
   * Update checkpoint progress (incremental)
   */
  static async updateProgress(
    taskId: string,
    toolName: string,
    update: {
      completedItems?: number;
      progress?: number;
      partialResults?: any;
      step?: string;
      lastError?: string;
    }
  ): Promise<void> {
    try {
      const checkpoint = await this.loadCheckpoint(taskId, toolName);
      if (!checkpoint) {
        logger.warn('Cannot update progress - no checkpoint exists', { taskId, toolName });
        return;
      }
      
      // Merge updates
      const updated: Checkpoint = {
        ...checkpoint,
        ...update,
        updatedAt: new Date(),
      };
      
      await this.saveCheckpoint(updated);
    } catch (error) {
      logger.error('Failed to update checkpoint progress', {
        taskId,
        toolName,
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }
  
  /**
   * Increment attempt counter (for retry tracking)
   */
  static async incrementAttemptCount(taskId: string, toolName: string): Promise<number> {
    try {
      const checkpoint = await this.loadCheckpoint(taskId, toolName);
      if (!checkpoint) return 0;
      
      checkpoint.attemptCount++;
      await this.saveCheckpoint(checkpoint);
      
      return checkpoint.attemptCount;
    } catch (error) {
      logger.error('Failed to increment attempt count', {
        taskId,
        toolName,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return 0;
    }
  }
  
  /**
   * Check if should save checkpoint (based on interval)
   */
  static shouldSaveCheckpoint(completedItems: number): boolean {
    return completedItems % this.CHECKPOINT_INTERVAL === 0;
  }
  
  /**
   * Evaluate if partial results are usable
   */
  static evaluatePartialResults(
    checkpoint: Checkpoint,
    options: PartialResultsOptions
  ): {
    usable: boolean;
    completion: number;
    warning?: string;
    recommendation?: string;
  } {
    const completion = checkpoint.progress;
    const usable = completion >= options.minCompletionPercent;
    
    return {
      usable,
      completion,
      warning: usable ? options.warningMessage : undefined,
      recommendation: usable ? options.recommendation : undefined,
    };
  }
  
  /**
   * Format partial results with metadata
   */
  static formatPartialResults(
    checkpoint: Checkpoint,
    originalError: string,
    options: PartialResultsOptions
  ): {
    data: any;
    metadata: {
      isPartial: true;
      completion: number;
      completedItems: number;
      totalItems: number;
      warning: string;
      recommendation: string;
      originalError: string;
    };
  } {
    const evaluation = this.evaluatePartialResults(checkpoint, options);
    
    return {
      data: checkpoint.partialResults,
      metadata: {
        isPartial: true,
        completion: evaluation.completion,
        completedItems: checkpoint.completedItems,
        totalItems: checkpoint.totalItems,
        warning: evaluation.warning || 'Partial results due to error',
        recommendation: evaluation.recommendation || 'Consider retrying for complete results',
        originalError,
      },
    };
  }
  
  /**
   * Clean up old checkpoints (maintenance)
   */
  static async cleanupOldCheckpoints(): Promise<void> {
    try {
      // Redis TTL handles automatic cleanup
      // This is just for manual cleanup if needed
      const pattern = `${this.REDIS_KEY_PREFIX}:*`;
      const keys = await redis.keys(pattern);
      
      let cleaned = 0;
      for (const key of keys) {
        const data = await redis.get(key);
        if (!data) continue;
        
        const checkpoint = JSON.parse(data) as Checkpoint;
        const ageHours = (Date.now() - new Date(checkpoint.updatedAt).getTime()) / (1000 * 60 * 60);
        
        // Clean up checkpoints older than 48 hours
        if (ageHours > 48) {
          await redis.del(key);
          cleaned++;
        }
      }
      
      logger.info('🧹 Checkpoint cleanup completed', {
        totalKeys: keys.length,
        cleaned,
      });
    } catch (error) {
      logger.error('Failed to cleanup old checkpoints', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }
  
  /**
   * Get all checkpoints for a user (debugging/monitoring)
   */
  static async getUserCheckpoints(userId: string): Promise<Checkpoint[]> {
    try {
      const pattern = `${this.REDIS_KEY_PREFIX}:*`;
      const keys = await redis.keys(pattern);
      
      const checkpoints: Checkpoint[] = [];
      for (const key of keys) {
        const data = await redis.get(key);
        if (!data) continue;
        
        const checkpoint = JSON.parse(data) as Checkpoint;
        if (checkpoint.userId === userId) {
          checkpoint.createdAt = new Date(checkpoint.createdAt);
          checkpoint.updatedAt = new Date(checkpoint.updatedAt);
          checkpoints.push(checkpoint);
        }
      }
      
      return checkpoints;
    } catch (error) {
      logger.error('Failed to get user checkpoints', {
        userId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return [];
    }
  }
  
  /**
   * Get checkpoint statistics
   */
  static async getStatistics(): Promise<{
    totalCheckpoints: number;
    byTool: Record<string, number>;
    averageCompletion: number;
  }> {
    try {
      const pattern = `${this.REDIS_KEY_PREFIX}:*`;
      const keys = await redis.keys(pattern);
      
      const byTool: Record<string, number> = {};
      let totalProgress = 0;
      
      for (const key of keys) {
        const data = await redis.get(key);
        if (!data) continue;
        
        const checkpoint = JSON.parse(data) as Checkpoint;
        byTool[checkpoint.toolName] = (byTool[checkpoint.toolName] || 0) + 1;
        totalProgress += checkpoint.progress;
      }
      
      return {
        totalCheckpoints: keys.length,
        byTool,
        averageCompletion: keys.length > 0 ? totalProgress / keys.length : 0,
      };
    } catch (error) {
      logger.error('Failed to get checkpoint statistics', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return {
        totalCheckpoints: 0,
        byTool: {},
        averageCompletion: 0,
      };
    }
  }
  
  /**
   * Helper: Get Redis key
   */
  private static getRedisKey(taskId: string, toolName: string): string {
    return `${this.REDIS_KEY_PREFIX}:${taskId}:${toolName}`;
  }
}

