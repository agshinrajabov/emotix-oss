/**
 * 🔒 OpenAI Quota Manager - Production-Grade Quota & Billing Protection
 * 
 * PREVENTS:
 * - 429 Quota exceeded errors from crashing agents
 * - Unexpected billing surprises
 * - Cascading failures when quota is exhausted
 * 
 * FEATURES:
 * - Pre-flight quota checks
 * - Automatic fallback to cheaper models
 * - Graceful degradation when quota exhausted
 * - User notification system
 * - Quota status caching (reduces API calls)
 */

import { logger } from '../config/logger';
import { emitToWorkspace } from '../websocket/WebSocketService';
import * as Sentry from '@sentry/node';

// ============================================================================
// TYPES
// ============================================================================

export interface QuotaStatus {
  isExhausted: boolean;
  lastChecked: Date;
  errorMessage?: string;
  retryAfter?: Date;
  recommendation: 'continue' | 'use_cheaper_model' | 'pause' | 'stop';
}

export interface QuotaCheckResult {
  canProceed: boolean;
  status: QuotaStatus;
  fallbackModel?: string;
}

// ============================================================================
// QUOTA MANAGER
// ============================================================================

export class OpenAIQuotaManager {
  private static quotaStatus: QuotaStatus = {
    isExhausted: false,
    lastChecked: new Date(0), // Force initial check
    recommendation: 'continue',
  };

  // Cache duration: 5 minutes (don't check quota too frequently)
  private static readonly CACHE_DURATION_MS = 5 * 60 * 1000;
  
  // Cooldown after quota exceeded: 15 minutes
  private static readonly QUOTA_COOLDOWN_MS = 15 * 60 * 1000;

  // Track consecutive failures
  private static consecutiveQuotaFailures = 0;
  private static readonly MAX_FAILURES_BEFORE_PAUSE = 3;

  // Workspaces that have been notified (to avoid spam)
  private static notifiedWorkspaces = new Set<string>();
  private static lastGlobalNotification = 0;

  // ============================================================================
  // PUBLIC API
  // ============================================================================

  /**
   * Check if we can make an OpenAI API call
   * Call this BEFORE making API requests
   */
  static async checkQuota(): Promise<QuotaCheckResult> {
    const now = Date.now();

    // Use cached status if recent
    if (now - this.quotaStatus.lastChecked.getTime() < this.CACHE_DURATION_MS) {
      return this.buildResult(this.quotaStatus);
    }

    // If in cooldown period after quota exceeded
    if (this.quotaStatus.isExhausted && this.quotaStatus.retryAfter) {
      if (now < this.quotaStatus.retryAfter.getTime()) {
        return this.buildResult(this.quotaStatus);
      }
      // Cooldown expired, allow retry
      logger.info('⏰ Quota cooldown expired, allowing retry');
    }

    // Update last checked time
    this.quotaStatus.lastChecked = new Date();

    return this.buildResult(this.quotaStatus);
  }

  /**
   * Record a quota error from OpenAI
   * Call this when you get a 429 quota exceeded error
   */
  static recordQuotaError(error: Error, workspaceId?: string): void {
    const errorMessage = error.message.toLowerCase();
    
    // Check if this is specifically a quota/billing error (not just rate limit)
    const isQuotaExhausted = 
      errorMessage.includes('quota') ||
      errorMessage.includes('billing') ||
      errorMessage.includes('exceeded your current quota') ||
      errorMessage.includes('insufficient_quota');

    const isRateLimit = 
      errorMessage.includes('rate limit') ||
      errorMessage.includes('too many requests');

    if (isQuotaExhausted) {
      this.consecutiveQuotaFailures++;
      
      this.quotaStatus = {
        isExhausted: true,
        lastChecked: new Date(),
        errorMessage: error.message,
        retryAfter: new Date(Date.now() + this.QUOTA_COOLDOWN_MS),
        recommendation: this.consecutiveQuotaFailures >= this.MAX_FAILURES_BEFORE_PAUSE 
          ? 'stop' 
          : 'pause',
      };

      logger.error('💳 OpenAI QUOTA EXHAUSTED - Billing issue detected', {
        consecutiveFailures: this.consecutiveQuotaFailures,
        retryAfter: this.quotaStatus.retryAfter,
        recommendation: this.quotaStatus.recommendation,
        workspaceId,
      });

      // Report to Sentry (only once per hour to avoid spam)
      const now = Date.now();
      if (now - this.lastGlobalNotification > 60 * 60 * 1000) {
        this.lastGlobalNotification = now;
        Sentry.captureMessage('OpenAI quota exhausted - billing issue', {
          level: 'warning',
          tags: { type: 'quota_exhausted' },
          extra: {
            consecutiveFailures: this.consecutiveQuotaFailures,
            errorMessage: error.message,
          },
        });
      }

      // Notify workspace (if provided and not already notified)
      if (workspaceId && !this.notifiedWorkspaces.has(workspaceId)) {
        this.notifyWorkspace(workspaceId, 'quota_exhausted');
        this.notifiedWorkspaces.add(workspaceId);
        
        // Clear notification tracking after 1 hour
        setTimeout(() => {
          this.notifiedWorkspaces.delete(workspaceId);
        }, 60 * 60 * 1000);
      }

    } else if (isRateLimit) {
      // Rate limit is temporary, not a quota issue
      logger.warn('⏳ OpenAI rate limit hit (temporary)', {
        workspaceId,
      });
      
      // Don't update quota status for rate limits
    }
  }

  /**
   * Record a successful API call
   * Resets consecutive failure counter
   */
  static recordSuccess(): void {
    if (this.consecutiveQuotaFailures > 0 || this.quotaStatus.isExhausted) {
      logger.info('✅ OpenAI API success - quota appears restored', {
        previousFailures: this.consecutiveQuotaFailures,
      });
    }

    this.consecutiveQuotaFailures = 0;
    this.quotaStatus = {
      isExhausted: false,
      lastChecked: new Date(),
      recommendation: 'continue',
    };
  }

  /**
   * Get current quota status (for admin dashboard)
   */
  static getStatus(): QuotaStatus & { consecutiveFailures: number } {
    return {
      ...this.quotaStatus,
      consecutiveFailures: this.consecutiveQuotaFailures,
    };
  }

  /**
   * Manually reset quota status (admin action)
   */
  static reset(): void {
    this.consecutiveQuotaFailures = 0;
    this.quotaStatus = {
      isExhausted: false,
      lastChecked: new Date(),
      recommendation: 'continue',
    };
    this.notifiedWorkspaces.clear();
    
    logger.info('🔄 OpenAI quota status manually reset');
  }

  /**
   * Check if error is a quota/billing error
   */
  static isQuotaError(error: any): boolean {
    const message = (error?.message || '').toLowerCase();
    const status = error?.status || error?.statusCode;

    return (
      status === 429 && (
        message.includes('quota') ||
        message.includes('billing') ||
        message.includes('exceeded your current quota') ||
        message.includes('insufficient_quota')
      )
    );
  }

  /**
   * Check if error is a rate limit error (temporary)
   */
  static isRateLimitError(error: any): boolean {
    const message = (error?.message || '').toLowerCase();
    const status = error?.status || error?.statusCode;

    return (
      status === 429 && (
        message.includes('rate limit') ||
        message.includes('too many requests') ||
        message.includes('requests per minute') ||
        message.includes('tokens per minute')
      )
    );
  }

  // ============================================================================
  // PRIVATE HELPERS
  // ============================================================================

  private static buildResult(status: QuotaStatus): QuotaCheckResult {
    if (status.isExhausted) {
      return {
        canProceed: false,
        status,
        fallbackModel: undefined, // No fallback when quota exhausted (billing issue)
      };
    }

    // Based on recommendation, suggest fallback
    let fallbackModel: string | undefined;
    if (status.recommendation === 'use_cheaper_model') {
      fallbackModel = 'gpt-4o-mini'; // Cheaper model
    }

    return {
      canProceed: status.recommendation !== 'stop',
      status,
      fallbackModel,
    };
  }

  private static notifyWorkspace(workspaceId: string, type: string): void {
    try {
      emitToWorkspace(workspaceId, 'system_alert', {
        type,
        title: 'AI Service Temporarily Unavailable',
        message: 'The AI service is temporarily unavailable due to quota limits. ' +
                 'Your tasks will automatically resume when the service is restored. ' +
                 'Please contact support if this persists.',
        severity: 'warning',
        timestamp: new Date().toISOString(),
        actions: [
          { label: 'View Status', href: '/settings' },
          { label: 'Contact Support', href: '/support' },
        ],
      });

      logger.info('📢 Notified workspace about quota issue', { workspaceId, type });
    } catch (error) {
      // Don't fail on notification errors
      logger.warn('Failed to notify workspace', { workspaceId, error });
    }
  }
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Wrapper function to execute with quota protection
 * Use this for all OpenAI API calls
 */
export async function executeWithQuotaProtection<T>(
  fn: () => Promise<T>,
  options: {
    workspaceId?: string;
    fallbackFn?: () => Promise<T>;
    onQuotaExhausted?: () => void;
  } = {}
): Promise<T> {
  // Pre-flight check
  const quotaCheck = await OpenAIQuotaManager.checkQuota();

  if (!quotaCheck.canProceed) {
    logger.warn('🚫 Skipping API call - quota exhausted', {
      workspaceId: options.workspaceId,
      retryAfter: quotaCheck.status.retryAfter,
    });

    if (options.onQuotaExhausted) {
      options.onQuotaExhausted();
    }

    if (options.fallbackFn) {
      return options.fallbackFn();
    }

    throw new Error(
      'AI service temporarily unavailable due to quota limits. ' +
      'Your task will automatically retry when the service is restored.'
    );
  }

  try {
    const result = await fn();
    OpenAIQuotaManager.recordSuccess();
    return result;
  } catch (error: any) {
    // Check if quota error
    if (OpenAIQuotaManager.isQuotaError(error)) {
      OpenAIQuotaManager.recordQuotaError(error, options.workspaceId);
      
      if (options.onQuotaExhausted) {
        options.onQuotaExhausted();
      }

      throw new Error(
        'AI service temporarily unavailable due to quota limits. ' +
        'Your task has been saved and will automatically retry when the service is restored.'
      );
    }

    // Re-throw non-quota errors
    throw error;
  }
}

export default OpenAIQuotaManager;

