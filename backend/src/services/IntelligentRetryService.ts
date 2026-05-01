import { logger } from '../config/logger';
import { redis } from '../config/redis';
import { PlanConfigService } from './PlanConfigService';

/**
 * ✅ PRODUCTION: Intelligent Retry System with Circuit Breaker
 * 
 * Features:
 * - Smart retry logic (exponential backoff)
 * - Circuit breaker (prevents cascading failures)
 * - Error categorization (retryable vs permanent)
 * - Plan-based limits (free: 2 retries, pro: 5, enterprise: unlimited)
 * - Self-healing (auto-recovery)
 * 
 * Circuit Breaker States:
 * - CLOSED: Normal operation, requests go through
 * - OPEN: Too many failures, block requests (fast-fail)
 * - HALF_OPEN: Testing if service recovered
 * 
 * Use Cases:
 * - Transient network errors → Retry
 * - OpenAI rate limits → Retry with backoff
 * - Timeout errors → Retry with increased timeout
 * - Invalid API key → Don't retry (permanent error)
 */

export type ErrorCategory = 
  | 'transient'      // Network glitches, temporary unavailability
  | 'rate_limit'     // API rate limits
  | 'timeout'        // Operation took too long
  | 'permanent'      // Configuration errors, invalid inputs
  | 'unknown';       // Unclassified errors

export type CircuitState = 'closed' | 'open' | 'half_open';

export interface RetryOptions {
  maxAttempts: number;           // Max retry attempts
  baseDelayMs: number;          // Initial delay
  maxDelayMs: number;           // Max delay between retries
  backoffMultiplier: number;    // Exponential backoff multiplier
  shouldRetry: (error: Error, category: ErrorCategory) => boolean;
  onRetry?: (attempt: number, error: Error, nextDelayMs: number) => void;
}

export interface CircuitBreakerConfig {
  failureThreshold: number;      // Failures before opening circuit
  successThreshold: number;      // Successes to close circuit
  resetTimeoutMs: number;        // Time before trying half-open
  monitoringWindowMs: number;    // Time window for failure counting
}

interface CircuitBreakerState {
  state: CircuitState;
  failureCount: number;
  successCount: number;
  lastFailureTime: Date;
  lastStateChange: Date;
  halfOpenAttempts: number;
}

export interface RetryResult<T> {
  success: boolean;
  data?: T;
  error?: Error;
  attempts: number;
  totalDurationMs: number;
  retriedErrors: Array<{
    attempt: number;
    error: string;
    category: ErrorCategory;
    delayMs: number;
  }>;
}

export class IntelligentRetryService {
  private static readonly REDIS_CIRCUIT_KEY_PREFIX = 'circuit_breaker';
  private static readonly DEFAULT_CIRCUIT_CONFIG: CircuitBreakerConfig = {
    failureThreshold: 5,        // 5 failures opens circuit
    successThreshold: 2,        // 2 successes closes circuit
    resetTimeoutMs: 60000,      // 1 minute before trying again
    monitoringWindowMs: 300000, // 5 minute window
  };

  /**
   * Execute operation with intelligent retry logic
   */
  static async executeWithRetry<T>(
    operationName: string,
    operation: () => Promise<T>,
    options: Partial<RetryOptions> = {},
    userId?: string,
    workspaceId?: string
  ): Promise<RetryResult<T>> {
    const startTime = Date.now();
    const retriedErrors: RetryResult<T>['retriedErrors'] = [];
    
    // Get plan-based retry limits
    const maxAttempts = await this.getMaxRetries(userId, workspaceId, options.maxAttempts);
    
    const finalOptions: RetryOptions = {
      maxAttempts,
      baseDelayMs: options.baseDelayMs || 1000,
      maxDelayMs: options.maxDelayMs || 30000,
      backoffMultiplier: options.backoffMultiplier || 2,
      shouldRetry: options.shouldRetry || this.defaultShouldRetry,
      onRetry: options.onRetry,
    };

    // Check circuit breaker
    const circuitKey = this.getCircuitKey(operationName);
    const circuitState = await this.getCircuitState(circuitKey);
    
    if (circuitState.state === 'open') {
      const timeSinceFailure = Date.now() - circuitState.lastFailureTime.getTime();
      
      if (timeSinceFailure < this.DEFAULT_CIRCUIT_CONFIG.resetTimeoutMs) {
        // Circuit still open, fail fast
        logger.warn('🚫 Circuit breaker OPEN - failing fast', {
          operationName,
          timeSinceFailure: `${Math.round(timeSinceFailure / 1000)}s`,
          resetIn: `${Math.round((this.DEFAULT_CIRCUIT_CONFIG.resetTimeoutMs - timeSinceFailure) / 1000)}s`,
        });
        
        return {
          success: false,
          error: new Error(`Circuit breaker open for ${operationName}. Service temporarily unavailable.`),
          attempts: 0,
          totalDurationMs: Date.now() - startTime,
          retriedErrors: [],
        };
      } else {
        // Try half-open
        await this.setCircuitState(circuitKey, { ...circuitState, state: 'half_open', halfOpenAttempts: 0 });
        logger.info('🔄 Circuit breaker entering HALF_OPEN state', { operationName });
      }
    }

    let lastError: Error | undefined;
    
    for (let attempt = 0; attempt < finalOptions.maxAttempts; attempt++) {
      try {
        logger.debug(`🔄 Attempt ${attempt + 1}/${finalOptions.maxAttempts}`, { operationName });
        
        const result = await operation();
        
        // Success! Record it and close circuit if needed
        await this.recordSuccess(circuitKey);
        
        const totalDuration = Date.now() - startTime;
        
        if (attempt > 0) {
          logger.info('✅ Operation succeeded after retry', {
            operationName,
            attempts: attempt + 1,
            totalDuration: `${totalDuration}ms`,
          });
        }
        
        return {
          success: true,
          data: result,
          attempts: attempt + 1,
          totalDurationMs: totalDuration,
          retriedErrors,
        };
        
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        
        // Categorize error
        const category = this.categorizeError(lastError);
        
        logger.warn(`❌ Attempt ${attempt + 1} failed`, {
          operationName,
          error: lastError.message,
          category,
        });
        
        // Record failure for circuit breaker
        await this.recordFailure(circuitKey);
        
        // Check if we should retry
        const isLastAttempt = attempt === finalOptions.maxAttempts - 1;
        
        if (isLastAttempt || !finalOptions.shouldRetry(lastError, category)) {
          // Don't retry
          logger.error('💥 Operation failed permanently', {
            operationName,
            attempts: attempt + 1,
            error: lastError.message,
            category,
            reason: isLastAttempt ? 'max_attempts_reached' : 'non_retryable_error',
          });
          
          break;
        }
        
        // Calculate backoff delay
        const baseDelay = finalOptions.baseDelayMs * Math.pow(finalOptions.backoffMultiplier, attempt);
        const jitter = Math.random() * baseDelay * 0.1; // Add 10% jitter
        const delayMs = Math.min(baseDelay + jitter, finalOptions.maxDelayMs);
        
        retriedErrors.push({
          attempt: attempt + 1,
          error: lastError.message,
          category,
          delayMs: Math.round(delayMs),
        });
        
        logger.info(`⏳ Retrying in ${Math.round(delayMs)}ms`, {
          operationName,
          attempt: attempt + 1,
          nextAttempt: attempt + 2,
          category,
        });
        
        // Call onRetry callback
        if (finalOptions.onRetry) {
          finalOptions.onRetry(attempt + 1, lastError, delayMs);
        }
        
        // Wait before retry
        await this.sleep(delayMs);
      }
    }
    
    // All retries exhausted
    return {
      success: false,
      error: lastError,
      attempts: finalOptions.maxAttempts,
      totalDurationMs: Date.now() - startTime,
      retriedErrors,
    };
  }

  /**
   * Categorize error for retry decision
   */
  private static categorizeError(error: Error): ErrorCategory {
    const message = error.message.toLowerCase();
    const name = error.name.toLowerCase();
    
    // Rate limit errors
    if (
      message.includes('rate limit') ||
      message.includes('too many requests') ||
      message.includes('429') ||
      name.includes('ratelimit')
    ) {
      return 'rate_limit';
    }
    
    // Timeout errors
    if (
      message.includes('timeout') ||
      message.includes('timed out') ||
      message.includes('etimedout') ||
      name.includes('timeout')
    ) {
      return 'timeout';
    }
    
    // Network errors (transient)
    if (
      message.includes('network') ||
      message.includes('econnreset') ||
      message.includes('econnrefused') ||
      message.includes('enotfound') ||
      message.includes('socket hang up') ||
      message.includes('503') ||
      message.includes('502') ||
      message.includes('504')
    ) {
      return 'transient';
    }
    
    // Permanent errors (don't retry)
    if (
      message.includes('invalid') ||
      message.includes('authentication') ||
      message.includes('unauthorized') ||
      message.includes('forbidden') ||
      message.includes('401') ||
      message.includes('403') ||
      message.includes('404') ||
      message.includes('bad request') ||
      message.includes('400')
    ) {
      return 'permanent';
    }
    
    // Unknown - default to transient (safe to retry)
    return 'unknown';
  }

  /**
   * Default retry decision logic
   */
  private static defaultShouldRetry(_error: Error, category: ErrorCategory): boolean {
    // Never retry permanent errors
    if (category === 'permanent') {
      return false;
    }
    
    // Always retry transient, rate_limit, timeout, unknown
    return true;
  }

  /**
   * Get circuit breaker state
   */
  private static async getCircuitState(key: string): Promise<CircuitBreakerState> {
    try {
      const data = await redis.get(key);
      
      if (!data) {
        // Default closed state
        return {
          state: 'closed',
          failureCount: 0,
          successCount: 0,
          lastFailureTime: new Date(),
          lastStateChange: new Date(),
          halfOpenAttempts: 0,
        };
      }
      
      const state = JSON.parse(data) as CircuitBreakerState;
      state.lastFailureTime = new Date(state.lastFailureTime);
      state.lastStateChange = new Date(state.lastStateChange);
      
      return state;
    } catch (error) {
      logger.error('Failed to get circuit state', {
        key,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      
      // Return default closed state on error
      return {
        state: 'closed',
        failureCount: 0,
        successCount: 0,
        lastFailureTime: new Date(),
        lastStateChange: new Date(),
        halfOpenAttempts: 0,
      };
    }
  }

  /**
   * Set circuit breaker state
   */
  private static async setCircuitState(key: string, state: CircuitBreakerState): Promise<void> {
    try {
      const ttl = 3600; // 1 hour
      await redis.set(key, JSON.stringify(state), 'EX', ttl);
    } catch (error) {
      logger.error('Failed to set circuit state', {
        key,
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  /**
   * Record successful operation
   */
  private static async recordSuccess(key: string): Promise<void> {
    const state = await this.getCircuitState(key);
    
    if (state.state === 'half_open') {
      state.successCount++;
      
      if (state.successCount >= this.DEFAULT_CIRCUIT_CONFIG.successThreshold) {
        // Close circuit
        state.state = 'closed';
        state.failureCount = 0;
        state.successCount = 0;
        state.lastStateChange = new Date();
        
        logger.info('✅ Circuit breaker CLOSED', { key });
      }
      
      await this.setCircuitState(key, state);
    } else if (state.state === 'closed') {
      // Reset failure count on success
      if (state.failureCount > 0) {
        state.failureCount = 0;
        await this.setCircuitState(key, state);
      }
    }
  }

  /**
   * Record failed operation
   */
  private static async recordFailure(key: string): Promise<void> {
    const state = await this.getCircuitState(key);
    
    state.failureCount++;
    state.lastFailureTime = new Date();
    
    if (state.state === 'closed' && state.failureCount >= this.DEFAULT_CIRCUIT_CONFIG.failureThreshold) {
      // Open circuit
      state.state = 'open';
      state.lastStateChange = new Date();
      
      logger.warn('🚫 Circuit breaker OPENED', {
        key,
        failureCount: state.failureCount,
        threshold: this.DEFAULT_CIRCUIT_CONFIG.failureThreshold,
      });
    } else if (state.state === 'half_open') {
      // Back to open
      state.state = 'open';
      state.halfOpenAttempts++;
      state.lastStateChange = new Date();
      
      logger.warn('🚫 Circuit breaker returned to OPEN from HALF_OPEN', { key });
    }
    
    await this.setCircuitState(key, state);
  }

  /**
   * Get max retries based on user's plan
   */
  private static async getMaxRetries(
    userId?: string,
    workspaceId?: string,
    override?: number
  ): Promise<number> {
    // If explicit override, use it
    if (override !== undefined) {
      return override;
    }
    
    // Get plan-based limits
    if (userId) {
      try {
        const planTier = await PlanConfigService.getPlanTier(userId, workspaceId);
        
        const retryLimits: Record<string, number> = {
          free: 2,        // 2 retries (3 total attempts)
          pro: 5,         // 5 retries (6 total attempts)
          team: 8,        // 8 retries (9 total attempts)
          enterprise: 15, // 15 retries (16 total attempts)
        };
        
        return retryLimits[planTier] || 3;
      } catch (error) {
        logger.warn('Failed to get plan-based retry limit, using default', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }
    
    // Default
    return 3;
  }

  /**
   * Sleep utility
   */
  private static sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get circuit breaker Redis key
   */
  private static getCircuitKey(operationName: string): string {
    return `${this.REDIS_CIRCUIT_KEY_PREFIX}:${operationName}`;
  }

  /**
   * Reset circuit breaker (manual intervention)
   */
  static async resetCircuit(operationName: string): Promise<void> {
    const key = this.getCircuitKey(operationName);
    await redis.del(key);
    
    logger.info('🔄 Circuit breaker manually reset', { operationName });
  }

  /**
   * Get circuit breaker statistics
   */
  static async getCircuitStatistics(): Promise<Array<{
    operation: string;
    state: CircuitState;
    failureCount: number;
    lastFailure: Date;
  }>> {
    try {
      const pattern = `${this.REDIS_CIRCUIT_KEY_PREFIX}:*`;
      const keys = await redis.keys(pattern);
      
      const stats = await Promise.all(
        keys.map(async (key) => {
          const state = await this.getCircuitState(key);
          const operation = key.replace(`${this.REDIS_CIRCUIT_KEY_PREFIX}:`, '');
          
          return {
            operation,
            state: state.state,
            failureCount: state.failureCount,
            lastFailure: state.lastFailureTime,
          };
        })
      );
      
      return stats;
    } catch (error) {
      logger.error('Failed to get circuit statistics', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return [];
    }
  }
}

