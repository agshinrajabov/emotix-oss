/**
 * Gemini Adaptive Rate Limiter
 *
 * Centralized singleton that throttles all Gemini API calls using a token bucket.
 * Shared by GeminiClient and GeminiToolService.
 *
 * Features:
 * - Token bucket with configurable RPM from GEMINI_RPM_LIMIT env var
 * - acquire() — awaitable slot reservation before any API call
 * - reportRateLimit() — dynamically halves RPM on 429, min 2 RPM
 * - Auto-recovery — after 60s without a 429, slowly restores RPM (+2 per cycle)
 * - getStats() — observability: current RPM, queue depth, total 429s
 */

import { logger } from '../../config/logger';

interface RateLimiterStats {
  currentRpm: number;
  configuredRpm: number;
  queueDepth: number;
  total429s: number;
  lastRateLimitAt: Date | null;
  estimatedWaitMs: number;
}

interface QueuedRequest {
  resolve: () => void;
}

class GeminiRateLimiterSingleton {
  private configuredRpm: number;
  private currentRpm: number;
  private tokens: number;
  private lastRefillTime: number;
  private queue: QueuedRequest[] = [];
  private total429s = 0;
  private lastRateLimitAt: Date | null = null;
  private recoveryTimer: ReturnType<typeof setInterval> | null = null;
  private refillTimer: ReturnType<typeof setInterval> | null = null;
  private pauseUntil: number = 0; // Timestamp: no token refills until this time

  private static readonly MIN_RPM = 2;
  private static readonly RECOVERY_INTERVAL_MS = 60_000; // Check every 60s
  private static readonly RECOVERY_INCREMENT = 2; // Add 2 RPM per recovery cycle

  /** Maximum acceptable wait time (ms) before callers should fall back */
  readonly MAX_ACCEPTABLE_WAIT_MS = 15_000;

  constructor() {
    // Free tier = 10 RPM, Tier 1 = 300 RPM. Override via GEMINI_RPM_LIMIT env var.
    this.configuredRpm = parseInt(process.env.GEMINI_RPM_LIMIT || '10', 10);
    this.currentRpm = this.configuredRpm;
    this.tokens = this.currentRpm;
    this.lastRefillTime = Date.now();

    // Refill tokens every interval based on current RPM
    this.refillTimer = setInterval(() => this.refillTokens(), 1000);

    // Auto-recovery: if no 429 for 60s, slowly increase RPM
    this.recoveryTimer = setInterval(() => this.tryRecover(), GeminiRateLimiterSingleton.RECOVERY_INTERVAL_MS);

    logger.info('🚦 GeminiRateLimiter initialized', {
      configuredRpm: this.configuredRpm,
    });
  }

  /**
   * Acquire a request slot. Resolves immediately if tokens available,
   * otherwise queues and resolves when a token becomes available.
   */
  async acquire(): Promise<void> {
    this.refillTokens();

    if (this.tokens >= 1) {
      this.tokens -= 1;
      return;
    }

    // No tokens available — queue the request
    logger.info('🚦 GeminiRateLimiter: waiting for slot', {
      queueDepth: this.queue.length + 1,
      currentRpm: this.currentRpm,
    });

    return new Promise<void>((resolve) => {
      this.queue.push({ resolve });
    });
  }

  /**
   * Called when a 429 is received. Halves RPM (min 2) and optionally
   * pauses for the Retry-After duration.
   */
  reportRateLimit(retryAfterMs?: number): void {
    this.total429s++;
    this.lastRateLimitAt = new Date();

    const previousRpm = this.currentRpm;
    this.currentRpm = Math.max(
      GeminiRateLimiterSingleton.MIN_RPM,
      Math.floor(this.currentRpm / 2)
    );

    // Drain existing tokens to enforce the slowdown immediately
    this.tokens = 0;

    // If Retry-After is provided, pause token refills for that duration
    if (retryAfterMs && retryAfterMs > 0) {
      this.pauseUntil = Date.now() + retryAfterMs;
    }

    logger.warn('⚠️ Gemini 429 — reducing RPM', {
      previousRpm,
      newRpm: this.currentRpm,
      total429s: this.total429s,
      retryAfterMs,
      pauseUntil: this.pauseUntil > 0 ? new Date(this.pauseUntil).toISOString() : null,
    });
  }

  /**
   * Estimate how long a new request would wait in the queue (milliseconds).
   * Returns 0 if a slot is immediately available.
   */
  getEstimatedWaitMs(): number {
    // If paused due to Retry-After, include remaining pause time
    const now = Date.now();
    const pauseRemaining = this.pauseUntil > now ? this.pauseUntil - now : 0;

    // If tokens are available and not paused, no wait
    if (this.tokens >= 1 && pauseRemaining === 0) return 0;

    // Estimate: (queueDepth + 1) requests ahead, served at currentRpm / 60 per second
    const requestsAhead = this.queue.length + 1;
    const requestsPerSecond = this.currentRpm / 60;
    const queueWaitMs = requestsPerSecond > 0 ? (requestsAhead / requestsPerSecond) * 1000 : Infinity;

    return Math.max(pauseRemaining, queueWaitMs);
  }

  /**
   * Circuit breaker: returns true when Gemini should be skipped entirely.
   * Uses estimated wait time — skip when wait exceeds MAX_ACCEPTABLE_WAIT_MS.
   */
  shouldSkipGemini(): boolean {
    return this.getEstimatedWaitMs() > this.MAX_ACCEPTABLE_WAIT_MS;
  }

  /**
   * Get current stats for observability
   */
  getStats(): RateLimiterStats {
    return {
      currentRpm: this.currentRpm,
      configuredRpm: this.configuredRpm,
      queueDepth: this.queue.length,
      total429s: this.total429s,
      lastRateLimitAt: this.lastRateLimitAt,
      estimatedWaitMs: this.getEstimatedWaitMs(),
    };
  }

  /**
   * Refill tokens based on elapsed time and current RPM
   */
  private refillTokens(): void {
    const now = Date.now();

    // If paused (from Retry-After), don't refill tokens
    if (now < this.pauseUntil) return;

    const elapsedMs = now - this.lastRefillTime;

    // Tokens per millisecond = currentRpm / 60_000
    const newTokens = (elapsedMs * this.currentRpm) / 60_000;

    if (newTokens >= 0.01) {
      this.tokens = Math.min(this.tokens + newTokens, this.currentRpm);
      this.lastRefillTime = now;

      // Drain the queue if we have tokens
      while (this.queue.length > 0 && this.tokens >= 1) {
        this.tokens -= 1;
        const queued = this.queue.shift()!;
        queued.resolve();
      }
    }
  }

  /**
   * Auto-recovery: if no 429 for 60s, slowly increase RPM back toward configured max
   */
  private tryRecover(): void {
    if (!this.lastRateLimitAt) return;
    if (this.currentRpm >= this.configuredRpm) return;

    const msSinceLastRateLimit = Date.now() - this.lastRateLimitAt.getTime();

    if (msSinceLastRateLimit >= GeminiRateLimiterSingleton.RECOVERY_INTERVAL_MS) {
      const previousRpm = this.currentRpm;
      this.currentRpm = Math.min(
        this.configuredRpm,
        this.currentRpm + GeminiRateLimiterSingleton.RECOVERY_INCREMENT
      );

      if (this.currentRpm !== previousRpm) {
        logger.info('📈 GeminiRateLimiter: recovering RPM', {
          previousRpm,
          newRpm: this.currentRpm,
          configuredRpm: this.configuredRpm,
        });
      }
    }
  }

  /**
   * Cleanup timers (for testing / graceful shutdown)
   */
  destroy(): void {
    if (this.refillTimer) clearInterval(this.refillTimer);
    if (this.recoveryTimer) clearInterval(this.recoveryTimer);
  }
}

// Singleton export
export const GeminiRateLimiter = new GeminiRateLimiterSingleton();
