/**
 * Unified Error Recovery System
 * 
 * PRODUCTION-GRADE ERROR HANDLING - Never let users see failures!
 * 
 * Features:
 * - Automatic retry with exponential backoff
 * - Smart fallback strategies (expensive model → cheap model)
 * - Circuit breaker pattern
 * - Error pattern learning
 * - Graceful degradation
 */

import { logger } from '../../config/logger';

export type ErrorType = 
  | 'timeout' 
  | 'rate_limit' 
  | 'api_error' 
  | 'validation' 
  | 'network' 
  | 'permission' 
  | 'budget_exceeded'
  | 'unknown';

export interface ErrorContext {
  operation: string;
  attemptNumber: number;
  error: Error;
  errorType: ErrorType;
  metadata?: Record<string, any>;
}

export interface RetryStrategy {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  backoffMultiplier: number;
  shouldRetry: (error: ErrorContext) => boolean;
}

export interface FallbackStrategy {
  name: string;
  condition: (error: ErrorContext) => boolean;
  execute: (error: ErrorContext) => Promise<any>;
}

export interface CircuitBreakerState {
  failures: number;
  lastFailureTime?: Date;
  state: 'closed' | 'open' | 'half-open';
}

export class ErrorRecoverySystem {
  private static circuitBreakers: Map<string, CircuitBreakerState> = new Map();
  private static errorPatterns: Map<string, number> = new Map(); // Error type → count
  
  // Circuit breaker thresholds
  private static readonly CIRCUIT_BREAKER_THRESHOLD = 5; // Open after 5 failures
  private static readonly CIRCUIT_BREAKER_TIMEOUT = 60000; // 1 minute

  /**
   * Execute operation with automatic retry and fallback
   * THE MAIN METHOD - Use this for all operations!
   */
  static async executeWithRecovery<T>(
    operation: string,
    execute: () => Promise<T>,
    options?: {
      retryStrategy?: Partial<RetryStrategy>;
      fallbacks?: FallbackStrategy[];
      circuitBreaker?: boolean;
    }
  ): Promise<T> {
    const retryStrategy = this.buildRetryStrategy(options?.retryStrategy);
    const fallbacks = options?.fallbacks || [];
    const useCircuitBreaker = options?.circuitBreaker ?? true;
    
    // Check circuit breaker
    if (useCircuitBreaker && this.isCircuitOpen(operation)) {
      logger.warn('⚡ Circuit breaker OPEN - operation blocked', { operation });
      throw new Error(`Circuit breaker open for ${operation}`);
    }
    
    let lastError: ErrorContext | null = null;
    
    // Retry loop
    for (let attempt = 1; attempt <= retryStrategy.maxRetries; attempt++) {
      try {
        logger.info(`🔄 Executing operation (attempt ${attempt}/${retryStrategy.maxRetries})`, { operation });
        
        const result = await execute();
        
        // Success! Reset circuit breaker
        if (useCircuitBreaker) {
          this.recordSuccess(operation);
        }
        
        logger.info('✅ Operation succeeded', { operation, attempt });
        return result;
        
      } catch (error) {
        const errorType = this.classifyError(error);
        const errorContext: ErrorContext = {
          operation,
          attemptNumber: attempt,
          error: error instanceof Error ? error : new Error(String(error)),
          errorType,
        };
        
        lastError = errorContext;
        
        // Record error pattern
        this.recordErrorPattern(errorType);
        
        // Check if we should retry
        if (attempt < retryStrategy.maxRetries && retryStrategy.shouldRetry(errorContext)) {
          const delay = this.calculateDelay(attempt, retryStrategy, errorType);
          
          logger.warn(`⚠️ Operation failed, retrying in ${delay}ms`, {
            operation,
            attempt,
            errorType,
            error: error instanceof Error ? error.message : String(error),
          });
          
          await this.sleep(delay);
          continue;
        }
        
        // Max retries reached or should not retry
        logger.error('❌ Operation failed after retries', {
          operation,
          attempts: attempt,
          errorType,
        });
        
        // Record circuit breaker failure
        if (useCircuitBreaker) {
          this.recordFailure(operation);
        }
        
        break; // Exit retry loop
      }
    }
    
    // Try fallbacks
    if (lastError && fallbacks.length > 0) {
      logger.info(`🔄 Attempting ${fallbacks.length} fallback strategies`, { operation });
      
      for (const fallback of fallbacks) {
        if (fallback.condition(lastError)) {
          try {
            logger.info(`🔄 Executing fallback: ${fallback.name}`, { operation });
            const result = await fallback.execute(lastError);
            logger.info(`✅ Fallback succeeded: ${fallback.name}`, { operation });
            return result;
          } catch (fallbackError) {
            logger.error(`❌ Fallback failed: ${fallback.name}`, {
              operation,
              error: fallbackError instanceof Error ? fallbackError.message : String(fallbackError),
            });
          }
        }
      }
    }
    
    // All retries and fallbacks failed
    throw lastError?.error || new Error('Operation failed');
  }

  /**
   * Build retry strategy with defaults
   */
  private static buildRetryStrategy(partial?: Partial<RetryStrategy>): RetryStrategy {
    return {
      maxRetries: partial?.maxRetries ?? 3,
      baseDelayMs: partial?.baseDelayMs ?? 1000,
      maxDelayMs: partial?.maxDelayMs ?? 30000,
      backoffMultiplier: partial?.backoffMultiplier ?? 2,
      shouldRetry: partial?.shouldRetry ?? ((error: ErrorContext) => {
        // Default: retry on transient errors
        // ⚠️ budget_exceeded should NOT retry - needs model fallback instead
        return ['timeout', 'rate_limit', 'network', 'api_error'].includes(error.errorType);
      }),
    };
  }

  /**
   * Classify error type
   */
  private static classifyError(error: unknown): ErrorType {
    if (!(error instanceof Error)) {
      return 'unknown';
    }
    
    const message = error.message.toLowerCase();
    
    if (message.includes('timeout')) {
      return 'timeout';
    }
    
    if (message.includes('rate limit') || message.includes('429') ||
        message.includes('resource exhausted') || message.includes('resource_exhausted') ||
        message.includes('too many requests')) {
      return 'rate_limit';
    }
    
    if (message.includes('validation') || message.includes('invalid')) {
      return 'validation';
    }
    
    if (message.includes('network') || message.includes('econnreset') || message.includes('enotfound')) {
      return 'network';
    }
    
    if (message.includes('permission') || message.includes('unauthorized') || message.includes('403')) {
      return 'permission';
    }
    
    if (message.includes('budget') || message.includes('quota')) {
      return 'budget_exceeded';
    }
    
    if (message.includes('api') || message.includes('500') || message.includes('502') || message.includes('503')) {
      return 'api_error';
    }
    
    return 'unknown';
  }

  /**
   * Calculate retry delay with exponential backoff + jitter
   * For rate_limit errors, enforces a minimum 5s base delay to respect API cooldowns
   */
  private static calculateDelay(attempt: number, strategy: RetryStrategy, errorType?: ErrorType): number {
    // Rate limit errors need much longer cooldowns (10-60s range)
    const baseDelay = errorType === 'rate_limit'
      ? Math.max(strategy.baseDelayMs, 5000)
      : strategy.baseDelayMs;
    const exponentialDelay = baseDelay * Math.pow(strategy.backoffMultiplier, attempt - 1);
    const jitter = Math.random() * 1000; // Add random jitter to prevent thundering herd
    const delay = Math.min(exponentialDelay + jitter, strategy.maxDelayMs);
    return Math.floor(delay);
  }

  /**
   * Sleep utility
   */
  private static sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Circuit breaker: Check if circuit is open
   */
  private static isCircuitOpen(operation: string): boolean {
    const state = this.circuitBreakers.get(operation);
    if (!state) return false;
    
    if (state.state === 'closed') {
      return false;
    }
    
    if (state.state === 'open') {
      // Check if timeout has passed
      const timeSinceFailure = state.lastFailureTime 
        ? Date.now() - state.lastFailureTime.getTime()
        : 0;
      
      if (timeSinceFailure >= this.CIRCUIT_BREAKER_TIMEOUT) {
        // Move to half-open state
        state.state = 'half-open';
        logger.info('⚡ Circuit breaker moved to HALF-OPEN', { operation });
        return false;
      }
      
      return true;
    }
    
    // half-open state: allow limited attempts
    return false;
  }

  /**
   * Circuit breaker: Record success
   */
  private static recordSuccess(operation: string): void {
    const state = this.circuitBreakers.get(operation);
    if (state) {
      state.failures = 0;
      state.state = 'closed';
      state.lastFailureTime = undefined;
    }
  }

  /**
   * Circuit breaker: Record failure
   */
  private static recordFailure(operation: string): void {
    let state = this.circuitBreakers.get(operation);
    if (!state) {
      state = { failures: 0, state: 'closed' };
      this.circuitBreakers.set(operation, state);
    }
    
    state.failures++;
    state.lastFailureTime = new Date();
    
    if (state.failures >= this.CIRCUIT_BREAKER_THRESHOLD) {
      state.state = 'open';
      logger.error('⚡ Circuit breaker OPENED', {
        operation,
        failures: state.failures,
      });
    }
  }

  /**
   * Record error pattern for learning
   */
  private static recordErrorPattern(errorType: ErrorType): void {
    const count = this.errorPatterns.get(errorType) || 0;
    this.errorPatterns.set(errorType, count + 1);
  }

  /**
   * Get error statistics
   */
  static getErrorStats(): {
    totalErrors: number;
    byType: Record<ErrorType, number>;
    circuitBreakers: Array<{ operation: string; state: string; failures: number }>;
  } {
    const totalErrors = Array.from(this.errorPatterns.values()).reduce((sum, count) => sum + count, 0);
    
    const byType: Partial<Record<ErrorType, number>> = {};
    this.errorPatterns.forEach((count, type) => {
      byType[type as ErrorType] = count;
    });
    
    const circuitBreakers = Array.from(this.circuitBreakers.entries()).map(([operation, state]) => ({
      operation,
      state: state.state,
      failures: state.failures,
    }));
    
    return { totalErrors, byType: byType as Record<ErrorType, number>, circuitBreakers };
  }

  /**
   * Reset circuit breaker for operation
   */
  static resetCircuitBreaker(operation: string): void {
    this.circuitBreakers.delete(operation);
    logger.info('⚡ Circuit breaker manually reset', { operation });
  }

  /**
   * Common fallback strategies
   */
  static readonly COMMON_FALLBACKS = {
    /**
     * Fallback: Retry with cheaper model
     */
    useCheaperModel: (cheaperModel: string, execute: (model: string) => Promise<any>): FallbackStrategy => ({
      name: 'use_cheaper_model',
      condition: (error) => ['timeout', 'api_error', 'budget_exceeded'].includes(error.errorType),
      execute: async (error) => {
        logger.info('🔄 Fallback: Switching to cheaper model', { 
          from: error.metadata?.model, 
          to: cheaperModel 
        });
        return execute(cheaperModel);
      },
    }),
    
    /**
     * Fallback: Return cached result
     */
    useCachedResult: (getCached: () => Promise<any>): FallbackStrategy => ({
      name: 'use_cached_result',
      condition: () => true, // Always applicable
      execute: async () => {
        logger.info('🔄 Fallback: Using cached result');
        return getCached();
      },
    }),
    
    /**
     * Fallback: Return graceful degradation
     */
    gracefulDegradation: (degradedResult: any): FallbackStrategy => ({
      name: 'graceful_degradation',
      condition: () => true,
      execute: async () => {
        logger.info('🔄 Fallback: Graceful degradation');
        return degradedResult;
      },
    }),
  };
}

