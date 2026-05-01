import { logger } from '../config/logger';

/**
 * RateLimitHandler - Handles OpenAI API rate limit errors and network errors with exponential backoff
 * Provides retry logic with increasing wait times for rate-limited and network-failed requests
 */
export class RateLimitHandler {
  private static readonly MAX_RETRIES = 5;
  private static readonly MAX_NETWORK_RETRIES = 10; // More retries for network errors (internet can be flaky)
  private static readonly BASE_DELAY_MS = 1000; // Start with 1 second
  private static readonly MAX_DELAY_MS = 60000; // Max 60 seconds
  private static readonly NETWORK_BASE_DELAY_MS = 2000; // Start with 2 seconds for network errors
  private static readonly NETWORK_MAX_DELAY_MS = 30000; // Max 30 seconds for network retries

  /**
   * Check if an error is a rate limit error
   */
  static isRateLimitError(error: any): boolean {
    const errorMessage = error?.message || '';
    const errorStatus = error?.status || error?.statusCode;

    return (
      errorStatus === 429 ||
      errorMessage.includes('rate_limit_exceeded') ||
      errorMessage.includes('Rate limit') ||
      errorMessage.includes('Too many requests') ||
      errorMessage.includes('quota') ||
      errorMessage.includes('Resource exhausted') ||
      errorMessage.includes('RESOURCE_EXHAUSTED')
    );
  }

  /**
   * Check if an error is a network error (connection issues, timeouts, etc.)
   */
  static isNetworkError(error: any): boolean {
    const errorMessage = (error?.message || '').toLowerCase();
    const errorCode = (error?.code || '').toLowerCase();
    const errorStack = (error?.stack || '').toLowerCase();

    return (
      // Node.js error codes
      errorCode === 'econnrefused' ||
      errorCode === 'econnreset' ||
      errorCode === 'etimedout' ||
      errorCode === 'enotfound' ||
      errorCode === 'eai_again' ||
      errorCode === 'socket hang up' ||
      // Error message patterns
      errorMessage.includes('network') ||
      errorMessage.includes('connection') ||
      errorMessage.includes('timeout') ||
      errorMessage.includes('econnrefused') ||
      errorMessage.includes('econnreset') ||
      errorMessage.includes('etimedout') ||
      errorMessage.includes('enotfound') ||
      errorMessage.includes('socket') ||
      errorMessage.includes('hang up') ||
      errorMessage.includes('terminated') ||
      errorMessage.includes('fetch failed') ||
      errorMessage.includes('request failed') ||
      // Stack trace patterns
      errorStack.includes('tls') ||
      errorStack.includes('socket') ||
      errorStack.includes('tcp') ||
      // HTTP status codes that indicate network issues
      error?.status === 503 || // Service Unavailable
      error?.status === 504 || // Gateway Timeout
      error?.status === 502 || // Bad Gateway
      error?.statusCode === 503 ||
      error?.statusCode === 504 ||
      error?.statusCode === 502
    );
  }

  /**
   * Calculate exponential backoff delay
   */
  static calculateBackoffDelay(attemptNumber: number): number {
    const delay = Math.min(
      this.BASE_DELAY_MS * Math.pow(2, attemptNumber),
      this.MAX_DELAY_MS
    );

    // Add jitter (±20%) to prevent thundering herd
    const jitter = delay * 0.2 * (Math.random() - 0.5);
    return Math.round(delay + jitter);
  }

  /**
   * Wait for a specified duration
   */
  static async wait(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Execute a function with timeout protection
   */
  static async executeWithTimeout<T>(
    fn: () => Promise<T>,
    timeoutMs: number,
    timeoutMessage: string = 'Operation timed out'
  ): Promise<T> {
    return Promise.race([
      fn(),
      new Promise<T>((_, reject) =>
        setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs)
      ),
    ]);
  }

  /**
   * Calculate exponential backoff delay for network errors
   */
  static calculateNetworkBackoffDelay(attemptNumber: number): number {
    const delay = Math.min(
      this.NETWORK_BASE_DELAY_MS * Math.pow(2, attemptNumber),
      this.NETWORK_MAX_DELAY_MS
    );

    // Add jitter (±20%) to prevent thundering herd
    const jitter = delay * 0.2 * (Math.random() - 0.5);
    return Math.round(delay + jitter);
  }

  /**
   * Execute a function with rate limit retry logic
   */
  static async executeWithRetry<T>(
    fn: () => Promise<T>,
    context: {
      agentId?: string;
      agentName?: string;
      taskId?: string;
      taskTitle?: string;
    } = {}
  ): Promise<T> {
    let lastError: any;

    for (let attempt = 0; attempt < this.MAX_RETRIES; attempt++) {
      try {
        // Try to execute the function
        return await fn();
      } catch (error: any) {
        lastError = error;

        // Check if this is a rate limit error
        if (!this.isRateLimitError(error)) {
          // Not a rate limit error, throw immediately
          throw error;
        }

        // This is a rate limit error
        const isLastAttempt = attempt === this.MAX_RETRIES - 1;

        if (isLastAttempt) {
          // No more retries, throw the error
          logger.error('⛔ Max retries reached for rate-limited request', {
            agentId: context.agentId,
            agentName: context.agentName,
            taskId: context.taskId,
            taskTitle: context.taskTitle,
            attempts: this.MAX_RETRIES,
            error: error.message,
          });
          throw new Error(
            `OpenAI rate limit exceeded after ${this.MAX_RETRIES} attempts. ` +
            `Please wait a few minutes and try again, or break the task into smaller pieces.`
          );
        }

        // Calculate backoff delay
        const delayMs = this.calculateBackoffDelay(attempt);
        const delaySec = Math.round(delayMs / 1000);

        logger.warn('⏳ Rate limit hit, waiting before retry...', {
          agentId: context.agentId,
          agentName: context.agentName,
          taskId: context.taskId,
          taskTitle: context.taskTitle,
          attempt: attempt + 1,
          maxRetries: this.MAX_RETRIES,
          waitSeconds: delaySec,
          error: error.message,
        });

        // Wait before retrying
        await this.wait(delayMs);

        logger.info('🔄 Retrying after rate limit wait...', {
          agentId: context.agentId,
          attempt: attempt + 2,
        });
      }
    }

    // This should never be reached, but TypeScript needs it
    throw lastError;
  }

  /**
   * Execute a function with network error retry logic
   * Automatically retries on network failures with exponential backoff
   */
  static async executeWithNetworkRetry<T>(
    fn: () => Promise<T>,
    context: {
      agentId?: string;
      agentName?: string;
      taskId?: string;
      taskTitle?: string;
    } = {}
  ): Promise<T> {
    let lastError: any;
    const maxRetries = this.MAX_NETWORK_RETRIES;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        // Try to execute the function
        return await fn();
      } catch (error: any) {
        lastError = error;

        // Check if this is a network error
        if (!this.isNetworkError(error)) {
          // Not a network error, throw immediately
          throw error;
        }

        // This is a network error
        const isLastAttempt = attempt === maxRetries - 1;

        if (isLastAttempt) {
          // No more retries, throw the error
          logger.error('⛔ Max network retries reached', {
            agentId: context.agentId,
            agentName: context.agentName,
            taskId: context.taskId,
            taskTitle: context.taskTitle,
            attempts: maxRetries,
            error: error.message,
            errorCode: error.code,
          });
          throw new Error(
            `Network error persisted after ${maxRetries} attempts: ${error.message}. ` +
            `Please check your internet connection and try again.`
          );
        }

        // Calculate backoff delay for network errors
        const delayMs = this.calculateNetworkBackoffDelay(attempt);
        const delaySec = Math.round(delayMs / 1000);

        logger.warn('🌐 Network error detected, waiting before retry...', {
          agentId: context.agentId,
          agentName: context.agentName,
          taskId: context.taskId,
          taskTitle: context.taskTitle,
          attempt: attempt + 1,
          maxRetries,
          waitSeconds: delaySec,
          error: error.message,
          errorCode: error.code,
        });

        // Wait before retrying
        await this.wait(delayMs);

        logger.info('🔄 Retrying after network error...', {
          agentId: context.agentId,
          attempt: attempt + 2,
        });
      }
    }

    // This should never be reached, but TypeScript needs it
    throw lastError;
  }

  /**
   * Execute a function with both rate limit AND network error retry logic
   * This is the recommended method for API calls that can fail due to either issue
   */
  static async executeWithFullRetry<T>(
    fn: () => Promise<T>,
    context: {
      agentId?: string;
      agentName?: string;
      taskId?: string;
      taskTitle?: string;
    } = {}
  ): Promise<T> {
    // First try with network retry (handles connection issues)
    try {
      return await this.executeWithNetworkRetry(fn, context);
    } catch (networkError: any) {
      // If it's a rate limit error, try rate limit retry
      if (this.isRateLimitError(networkError)) {
        return await this.executeWithRetry(fn, context);
      }
      // Otherwise, rethrow the network error
      throw networkError;
    }
  }

  /**
   * Get a user-friendly error message for rate limit errors
   */
  static getUserFriendlyMessage(attemptCount: number): string {
    if (attemptCount === 1) {
      return 'OpenAI API rate limit reached. Automatically retrying with backoff...';
    } else if (attemptCount < this.MAX_RETRIES) {
      return `OpenAI API rate limit still active. Retry ${attemptCount}/${this.MAX_RETRIES}...`;
    } else {
      return `OpenAI API rate limit exceeded after ${this.MAX_RETRIES} attempts. Please wait a few minutes and try again.`;
    }
  }
}
