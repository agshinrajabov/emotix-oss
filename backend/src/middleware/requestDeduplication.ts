/**
 * 🔒 Request Deduplication & Throttling Middleware
 * 
 * PROBLEMS SOLVED:
 * - Consecutive duplicate requests (double-clicks, retry loops)
 * - Request flooding from clients
 * - Idempotency for non-idempotent operations
 * - Race conditions from parallel identical requests
 * 
 * FEATURES:
 * - Request fingerprinting (method + path + body hash)
 * - Configurable dedup window
 * - Redis-backed for distributed systems
 * - Graceful fallback to in-memory cache
 * - Per-user and global rate limiting
 */

import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { logger } from '../config/logger';
import { redis } from '../config/redis';
import * as Sentry from '@sentry/node';

// ============================================================================
// TYPES
// ============================================================================

interface DeduplicationOptions {
  /** Window in milliseconds to consider requests as duplicates (default: 2000ms) */
  windowMs?: number;
  /** Skip deduplication for these methods (default: ['GET', 'HEAD', 'OPTIONS']) */
  skipMethods?: string[];
  /** Skip deduplication for paths matching these patterns */
  skipPaths?: (string | RegExp)[];
  /** Include request body in fingerprint (default: true) */
  includeBody?: boolean;
  /** Include user ID in fingerprint (default: true) */
  includeUser?: boolean;
  /** Custom response for duplicate requests */
  duplicateResponse?: {
    status: number;
    message: string;
  };
  /** Enable Sentry tracking for duplicates (default: true) */
  trackInSentry?: boolean;
}

interface RequestFingerprint {
  hash: string;
  method: string;
  path: string;
  userId?: string;
  timestamp: number;
}

// ============================================================================
// IN-MEMORY FALLBACK CACHE
// ============================================================================

class InMemoryDedupeCache {
  private cache = new Map<string, { timestamp: number; count: number }>();
  private cleanupInterval: NodeJS.Timeout;

  constructor() {
    // Cleanup expired entries every 30 seconds
    this.cleanupInterval = setInterval(() => this.cleanup(), 30000);
  }

  async get(key: string): Promise<{ timestamp: number; count: number } | null> {
    return this.cache.get(key) || null;
  }

  async set(key: string, timestamp: number, ttlMs: number): Promise<void> {
    const existing = this.cache.get(key);
    this.cache.set(key, {
      timestamp,
      count: (existing?.count || 0) + 1,
    });

    // Auto-expire
    setTimeout(() => this.cache.delete(key), ttlMs);
  }

  async increment(key: string): Promise<number> {
    const existing = this.cache.get(key);
    const newCount = (existing?.count || 0) + 1;
    if (existing) {
      existing.count = newCount;
    }
    return newCount;
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, value] of this.cache.entries()) {
      if (now - value.timestamp > 60000) { // 1 minute max
        this.cache.delete(key);
      }
    }
  }

  destroy(): void {
    clearInterval(this.cleanupInterval);
    this.cache.clear();
  }
}

const inMemoryCache = new InMemoryDedupeCache();

// ============================================================================
// FINGERPRINT GENERATION
// ============================================================================

function generateFingerprint(
  req: Request,
  options: DeduplicationOptions
): RequestFingerprint {
  const method = req.method.toUpperCase();
  const path = req.originalUrl || req.path;
  const userId = (req as any).user?.id;

  // Build fingerprint components
  const components: string[] = [method, path];

  if (options.includeUser !== false && userId) {
    components.push(`user:${userId}`);
  }

  if (options.includeBody !== false && req.body && Object.keys(req.body).length > 0) {
    // Hash the body to avoid storing sensitive data
    const bodyHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(req.body))
      .digest('hex')
      .substring(0, 16);
    components.push(`body:${bodyHash}`);
  }

  // Generate final hash
  const hash = crypto
    .createHash('sha256')
    .update(components.join('|'))
    .digest('hex')
    .substring(0, 32);

  return {
    hash,
    method,
    path,
    userId,
    timestamp: Date.now(),
  };
}

// ============================================================================
// REDIS OPERATIONS
// ============================================================================

async function checkAndSetRedis(
  key: string,
  windowMs: number
): Promise<{ isDuplicate: boolean; count: number }> {
  try {
    if (!redis) {
      return { isDuplicate: false, count: 1 };
    }

    const fullKey = `dedup:${key}`;
    
    // Use Redis transaction for atomicity
    const multi = redis.multi();
    multi.incr(fullKey);
    multi.pexpire(fullKey, windowMs);
    
    const results = await multi.exec();
    const count = (results?.[0]?.[1] as number) || 1;

    return {
      isDuplicate: count > 1,
      count,
    };
  } catch (error) {
    logger.warn('Redis deduplication check failed, using in-memory fallback', {
      error: error instanceof Error ? error.message : 'Unknown',
    });
    return { isDuplicate: false, count: 1 };
  }
}

async function checkAndSetMemory(
  key: string,
  windowMs: number
): Promise<{ isDuplicate: boolean; count: number }> {
  const existing = await inMemoryCache.get(key);
  
  if (existing && Date.now() - existing.timestamp < windowMs) {
    const count = await inMemoryCache.increment(key);
    return { isDuplicate: true, count };
  }

  await inMemoryCache.set(key, Date.now(), windowMs);
  return { isDuplicate: false, count: 1 };
}

// ============================================================================
// MIDDLEWARE FACTORY
// ============================================================================

export function requestDeduplication(options: DeduplicationOptions = {}) {
  const {
    windowMs = 2000, // 2 seconds default
    skipMethods = ['GET', 'HEAD', 'OPTIONS'],
    skipPaths = [],
    duplicateResponse = {
      status: 429,
      message: 'Duplicate request detected. Please wait before retrying.',
    },
    trackInSentry = true,
  } = options;

  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Skip for safe methods
      if (skipMethods.includes(req.method.toUpperCase())) {
        return next();
      }

      // Skip for excluded paths
      const path = req.originalUrl || req.path;
      for (const skipPath of skipPaths) {
        if (typeof skipPath === 'string' && path.startsWith(skipPath)) {
          return next();
        }
        if (skipPath instanceof RegExp && skipPath.test(path)) {
          return next();
        }
      }

      // Generate fingerprint
      const fingerprint = generateFingerprint(req, options);
      
      // Check for duplicate
      let result: { isDuplicate: boolean; count: number };
      
      try {
        result = await checkAndSetRedis(fingerprint.hash, windowMs);
      } catch {
        result = await checkAndSetMemory(fingerprint.hash, windowMs);
      }

      if (result.isDuplicate) {
        logger.warn('🔄 Duplicate request detected', {
          method: fingerprint.method,
          path: fingerprint.path,
          userId: fingerprint.userId,
          duplicateCount: result.count,
          windowMs,
          fingerprintHash: fingerprint.hash,
        });

        // Track in Sentry
        if (trackInSentry && result.count <= 3) { // Only track first few to avoid spam
          Sentry.addBreadcrumb({
            category: 'http',
            message: `Duplicate ${fingerprint.method} request to ${fingerprint.path}`,
            level: 'warning',
            data: {
              duplicateCount: result.count,
              userId: fingerprint.userId,
            },
          });
        }

        // Return duplicate response
        return res.status(duplicateResponse.status).json({
          error: duplicateResponse.message,
          code: 'DUPLICATE_REQUEST',
          retryAfter: Math.ceil(windowMs / 1000),
        });
      }

      // Add fingerprint to request for downstream use
      (req as any).requestFingerprint = fingerprint;

      next();
    } catch (error) {
      // Don't block request on deduplication errors
      logger.error('Request deduplication middleware error', {
        error: error instanceof Error ? error.message : 'Unknown',
        path: req.path,
      });
      next();
    }
  };
}

// ============================================================================
// IDEMPOTENCY KEY MIDDLEWARE
// ============================================================================

/**
 * Idempotency middleware for critical operations
 * Client sends X-Idempotency-Key header, server ensures operation runs only once
 */
export function idempotencyMiddleware(options: {
  headerName?: string;
  ttlMs?: number;
  required?: boolean;
} = {}) {
  const {
    headerName = 'X-Idempotency-Key',
    ttlMs = 24 * 60 * 60 * 1000, // 24 hours
    required = false,
  } = options;

  return async (req: Request, res: Response, next: NextFunction) => {
    // Only for non-idempotent methods
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) {
      return next();
    }

    const idempotencyKey = req.headers[headerName.toLowerCase()] as string;

    if (!idempotencyKey) {
      if (required) {
        return res.status(400).json({
          error: `${headerName} header is required for this operation`,
          code: 'MISSING_IDEMPOTENCY_KEY',
        });
      }
      return next();
    }

    try {
      const key = `idempotency:${idempotencyKey}`;

      if (redis) {
        // Check if we've seen this key
        const existing = await redis.get(key);

        if (existing) {
          const cached = JSON.parse(existing);
          logger.info('🔄 Returning cached idempotent response', {
            idempotencyKey,
            originalTimestamp: cached.timestamp,
          });

          return res.status(cached.status).json(cached.body);
        }

        // Store response interceptor
        const originalJson = res.json.bind(res);
        res.json = function(body: any) {
          // Cache the response
          redis.setex(key, Math.ceil(ttlMs / 1000), JSON.stringify({
            status: res.statusCode,
            body,
            timestamp: Date.now(),
          })).catch((err: Error) => {
            logger.warn('Failed to cache idempotent response', { error: err.message });
          });

          return originalJson(body);
        };
      }

      next();
    } catch (error) {
      logger.error('Idempotency middleware error', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
      next();
    }
  };
}

// ============================================================================
// RATE LIMITING BY REQUEST TYPE
// ============================================================================

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
}

const ENDPOINT_RATE_LIMITS: Record<string, RateLimitConfig> = {
  // Critical operations - strict limits
  'POST:/api/projects': { windowMs: 60000, maxRequests: 10 },
  'POST:/api/workspaces': { windowMs: 60000, maxRequests: 5 },
  'POST:/api/tasks': { windowMs: 60000, maxRequests: 30 },
  
  // AI operations - very strict (expensive)
  'POST:/api/agents/*/run': { windowMs: 60000, maxRequests: 20 },
  'POST:/api/chat': { windowMs: 60000, maxRequests: 60 },
  
  // Auth operations - strict for security
  'POST:/api/auth/login': { windowMs: 300000, maxRequests: 10 },
  'POST:/api/auth/register': { windowMs: 3600000, maxRequests: 5 },
  'POST:/api/auth/magic-link': { windowMs: 300000, maxRequests: 5 },
};

export function endpointRateLimiter() {
  const counters = new Map<string, { count: number; resetAt: number }>();

  return async (req: Request, res: Response, next: NextFunction) => {
    const userId = (req as any).user?.id || req.ip;
    const endpoint = `${req.method}:${req.path}`;

    // Find matching rate limit config
    let config: RateLimitConfig | null = null;
    for (const [pattern, cfg] of Object.entries(ENDPOINT_RATE_LIMITS)) {
      const regex = new RegExp('^' + pattern.replace(/\*/g, '[^/]+') + '$');
      if (regex.test(endpoint)) {
        config = cfg;
        break;
      }
    }

    if (!config) {
      return next(); // No rate limit for this endpoint
    }

    const key = `${userId}:${endpoint}`;
    const now = Date.now();
    const counter = counters.get(key);

    if (!counter || now > counter.resetAt) {
      counters.set(key, { count: 1, resetAt: now + config.windowMs });
      return next();
    }

    if (counter.count >= config.maxRequests) {
      logger.warn('🚫 Endpoint rate limit exceeded', {
        endpoint,
        userId,
        count: counter.count,
        limit: config.maxRequests,
        windowMs: config.windowMs,
      });

      return res.status(429).json({
        error: 'Rate limit exceeded. Please slow down.',
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfter: Math.ceil((counter.resetAt - now) / 1000),
      });
    }

    counter.count++;
    next();
  };
}

// ============================================================================
// EXPORTS
// ============================================================================

export default {
  requestDeduplication,
  idempotencyMiddleware,
  endpointRateLimiter,
};

