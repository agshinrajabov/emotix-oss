import { AppDataSource } from '../config/database';
import { AutonomousTask } from '../models/AutonomousTask';
import { QualityConfigService } from './QualityConfigService';
import { logger } from '../config/logger';
import { AutonomousAuditService } from './AutonomousAuditService';

/**
 * AutonomousRetryService
 * Handles retry logic with exponential backoff for failed autonomous tasks
 *
 * Features:
 * - Exponential backoff with jitter
 * - Configurable retry limits
 * - Error type classification
 * - Retry history tracking
 */
export class AutonomousRetryService {
  /**
   * Check if a task should be retried based on error type and retry count
   */
  static async shouldRetry(
    task: AutonomousTask,
    errorType: string,
    errorMessage: string
  ): Promise<{
    shouldRetry: boolean;
    delayMs: number;
    reason: string;
  }> {
    const retryConfig = await QualityConfigService.getRetryConfig();

    if (!retryConfig?.enabled) {
      return {
        shouldRetry: false,
        delayMs: 0,
        reason: 'Retry system is disabled',
      };
    }

    const currentRetryCount = task.executionMetadata?.retryCount || 0;

    if (currentRetryCount >= retryConfig.maxRetries) {
      return {
        shouldRetry: false,
        delayMs: 0,
        reason: `Max retries (${retryConfig.maxRetries}) reached`,
      };
    }

    // Check if error type is retryable
    const normalizedErrorType = this.classifyError(errorType, errorMessage);
    const isRetryable = retryConfig.retryableErrors.includes(normalizedErrorType);

    if (!isRetryable) {
      return {
        shouldRetry: false,
        delayMs: 0,
        reason: `Error type '${normalizedErrorType}' is not retryable`,
      };
    }

    // Calculate delay with exponential backoff and jitter
    const delayMs = this.calculateDelay(
      currentRetryCount,
      retryConfig.baseDelayMs,
      retryConfig.maxDelayMs,
      retryConfig.backoffMultiplier
    );

    return {
      shouldRetry: true,
      delayMs,
      reason: `Retryable error '${normalizedErrorType}', attempt ${currentRetryCount + 1} of ${retryConfig.maxRetries}`,
    };
  }

  /**
   * Classify an error into a standard error type
   */
  static classifyError(errorType: string, errorMessage: string): string {
    const lowerMessage = errorMessage.toLowerCase();
    const lowerType = errorType.toLowerCase();

    // Network/connectivity errors
    if (
      lowerMessage.includes('econnrefused') ||
      lowerMessage.includes('econnreset') ||
      lowerMessage.includes('etimedout') ||
      lowerMessage.includes('network') ||
      lowerType.includes('network')
    ) {
      return 'network_error';
    }

    // Timeout errors
    if (
      lowerMessage.includes('timeout') ||
      lowerMessage.includes('timed out') ||
      lowerType.includes('timeout')
    ) {
      return 'timeout';
    }

    // Rate limit errors
    if (
      lowerMessage.includes('rate limit') ||
      lowerMessage.includes('too many requests') ||
      lowerMessage.includes('429') ||
      lowerType.includes('rate')
    ) {
      return 'rate_limit';
    }

    // AI service unavailable
    if (
      lowerMessage.includes('service unavailable') ||
      lowerMessage.includes('503') ||
      lowerMessage.includes('overloaded') ||
      lowerMessage.includes('ai service') ||
      lowerType.includes('ai_service')
    ) {
      return 'ai_service_unavailable';
    }

    // Temporary/transient failures
    if (
      lowerMessage.includes('temporary') ||
      lowerMessage.includes('transient') ||
      lowerMessage.includes('retry') ||
      lowerMessage.includes('500') ||
      lowerMessage.includes('502') ||
      lowerMessage.includes('504')
    ) {
      return 'temporary_failure';
    }

    // Default: not retryable
    return 'permanent_failure';
  }

  /**
   * Calculate delay with exponential backoff and jitter
   */
  static calculateDelay(
    retryCount: number,
    baseDelayMs: number,
    maxDelayMs: number,
    multiplier: number
  ): number {
    // Exponential backoff: baseDelay * (multiplier ^ retryCount)
    const exponentialDelay = baseDelayMs * Math.pow(multiplier, retryCount);

    // Cap at maxDelay
    const cappedDelay = Math.min(exponentialDelay, maxDelayMs);

    // Add jitter (0-25% of delay) to prevent thundering herd
    const jitter = Math.random() * 0.25 * cappedDelay;

    return Math.round(cappedDelay + jitter);
  }

  /**
   * Schedule a task for retry
   */
  static async scheduleRetry(
    task: AutonomousTask,
    errorType: string,
    errorMessage: string
  ): Promise<{
    scheduled: boolean;
    nextRetryAt: Date | null;
    reason: string;
  }> {
    const retryDecision = await this.shouldRetry(task, errorType, errorMessage);

    if (!retryDecision.shouldRetry) {
      // Mark task as failed permanently
      await this.markTaskFailed(task, errorType, errorMessage, retryDecision.reason);
      return {
        scheduled: false,
        nextRetryAt: null,
        reason: retryDecision.reason,
      };
    }

    const repo = AppDataSource.getRepository(AutonomousTask);
    const currentRetryCount = task.executionMetadata?.retryCount || 0;
    const nextRetryAt = new Date(Date.now() + retryDecision.delayMs);

    // Update task with retry info
    task.status = 'approved'; // Reset to approved for re-execution
    task.executionMetadata = {
      ...task.executionMetadata,
      retryCount: currentRetryCount + 1,
      lastRetryAt: new Date(),
      nextRetryAt,
      errorMessage,
      retryHistory: [
        ...(task.executionMetadata?.retryHistory || []),
        {
          attemptNumber: currentRetryCount + 1,
          attemptedAt: new Date(),
          error: errorMessage,
          errorType: this.classifyError(errorType, errorMessage),
          delayMs: retryDecision.delayMs,
        },
      ],
    };

    await repo.save(task);

    // Log the retry scheduling
    await AutonomousAuditService.log({
      workspaceId: task.workspaceId,
      event: 'task_retry_scheduled',
      level: 'info',
      message: `Task "${task.title}" scheduled for retry #${currentRetryCount + 1}`,
      data: {
        taskId: task.id,
        retryCount: currentRetryCount + 1,
        delayMs: retryDecision.delayMs,
        nextRetryAt: nextRetryAt.toISOString(),
        errorType: this.classifyError(errorType, errorMessage),
      },
      reasoning: `Error classified as retryable. Scheduling retry with ${Math.round(retryDecision.delayMs / 1000)}s delay.`,
    });

    logger.info('🔄 Task scheduled for retry', {
      taskId: task.id,
      taskTitle: task.title,
      retryCount: currentRetryCount + 1,
      delayMs: retryDecision.delayMs,
      nextRetryAt,
    });

    return {
      scheduled: true,
      nextRetryAt,
      reason: retryDecision.reason,
    };
  }

  /**
   * Mark a task as permanently failed
   */
  private static async markTaskFailed(
    task: AutonomousTask,
    errorType: string,
    errorMessage: string,
    reason: string
  ): Promise<void> {
    const repo = AppDataSource.getRepository(AutonomousTask);

    task.status = 'failed';
    task.executionMetadata = {
      ...task.executionMetadata,
      errorMessage,
      completedAt: new Date(),
    };

    await repo.save(task);

    // Log the permanent failure
    await AutonomousAuditService.log({
      workspaceId: task.workspaceId,
      event: 'task_permanently_failed',
      level: 'error',
      message: `Task "${task.title}" permanently failed: ${reason}`,
      data: {
        taskId: task.id,
        errorType: this.classifyError(errorType, errorMessage),
        errorMessage,
        totalRetries: task.executionMetadata?.retryCount || 0,
      },
      reasoning: reason,
    });

    logger.warn('❌ Task permanently failed', {
      taskId: task.id,
      taskTitle: task.title,
      reason,
      totalRetries: task.executionMetadata?.retryCount || 0,
    });
  }

  /**
   * Get tasks that are ready for retry (nextRetryAt has passed)
   */
  static async getTasksReadyForRetry(workspaceId: string): Promise<AutonomousTask[]> {
    const repo = AppDataSource.getRepository(AutonomousTask);

    // Query tasks with status 'approved' that have a nextRetryAt in the past
    const tasks = await repo
      .createQueryBuilder('task')
      .where('task.workspaceId = :workspaceId', { workspaceId })
      .andWhere('task.status = :status', { status: 'approved' })
      .andWhere("task.executionMetadata->>'nextRetryAt' IS NOT NULL")
      .andWhere("(task.executionMetadata->>'nextRetryAt')::timestamp <= :now", { now: new Date() })
      .getMany();

    return tasks;
  }

  /**
   * Get retry statistics for a workspace
   */
  static async getRetryStats(workspaceId: string): Promise<{
    totalRetries: number;
    successfulRetries: number;
    failedAfterRetries: number;
    avgRetriesPerTask: number;
    mostCommonErrors: Array<{ errorType: string; count: number }>;
  }> {
    const repo = AppDataSource.getRepository(AutonomousTask);

    const tasksWithRetries = await repo
      .createQueryBuilder('task')
      .where('task.workspaceId = :workspaceId', { workspaceId })
      .andWhere("(task.executionMetadata->>'retryCount')::int > 0")
      .getMany();

    const errorCounts: Record<string, number> = {};
    let totalRetries = 0;
    let successfulRetries = 0;
    let failedAfterRetries = 0;

    for (const task of tasksWithRetries) {
      const retryCount = task.executionMetadata?.retryCount || 0;
      totalRetries += retryCount;

      if (task.status === 'completed') {
        successfulRetries++;
      } else if (task.status === 'failed') {
        failedAfterRetries++;
      }

      // Count error types from retry history
      for (const retry of task.executionMetadata?.retryHistory || []) {
        errorCounts[retry.errorType] = (errorCounts[retry.errorType] || 0) + 1;
      }
    }

    const mostCommonErrors = Object.entries(errorCounts)
      .map(([errorType, count]) => ({ errorType, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      totalRetries,
      successfulRetries,
      failedAfterRetries,
      avgRetriesPerTask: tasksWithRetries.length > 0 ? totalRetries / tasksWithRetries.length : 0,
      mostCommonErrors,
    };
  }
}
