import winston from 'winston';
import * as Sentry from '@sentry/node';
import { config } from './env';

/**
 * Winston Logger Configuration with Sentry integration
 */
const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.json()
);

const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: 'HH:mm:ss' }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    let msg = `${timestamp} [${level}]: ${message}`;
    if (Object.keys(meta).length > 0) {
      msg += ` ${JSON.stringify(meta)}`;
    }
    return msg;
  })
);

/**
 * Custom Sentry transport for Winston
 * Automatically sends error and critical logs to Sentry
 * 
 * PRODUCTION NOTES:
 * - Wrapped in try-catch to prevent unhandled rejections
 * - Gracefully handles Sentry failures
 * - Rate-limited to prevent flooding Sentry
 */
// Type-safe Sentry transport for Winston
class SentryTransport extends (winston.transports.Console as any) {
  private lastSentryError = 0;
  private sentryErrorCount = 0;
  private static readonly SENTRY_COOLDOWN_MS = 5000; // 5 second cooldown after errors
  private static readonly MAX_SENTRY_ERRORS = 10; // Max errors before disabling

  constructor(opts?: any) {
    super(opts);
  }

  log(info: any, callback: () => void) {
    setImmediate(() => {
      (this as any).emit('logged', info);
    });

    // Send errors to Sentry (with protection against Sentry failures)
    if (info.level === 'error') {
      // Rate limit check - prevent flooding Sentry
      const now = Date.now();
      if (this.sentryErrorCount >= SentryTransport.MAX_SENTRY_ERRORS) {
        // Sentry is having issues, skip sending
        callback();
        return;
      }

      if (now - this.lastSentryError < SentryTransport.SENTRY_COOLDOWN_MS) {
        // In cooldown period, skip this error
        callback();
        return;
      }

      try {
      const error = info.error || new Error(info.message);
        
        // Sanitize error to prevent circular references
        const sanitizedExtra = this.sanitizeForSentry(info);
      
      Sentry.captureException(error, {
        level: 'error',
          extra: sanitizedExtra,
        tags: {
          logger: 'winston',
        },
      });

        // Reset error count on success
        this.sentryErrorCount = 0;
      } catch (sentryError) {
        // Sentry failed - log locally and continue
        this.sentryErrorCount++;
        this.lastSentryError = now;
        
        // Don't log recursively - just output to console
        console.error('⚠️ Failed to send error to Sentry:', 
          sentryError instanceof Error ? sentryError.message : String(sentryError)
        );
      }
    }

    callback();
  }

  /**
   * Sanitize log info to prevent Sentry serialization errors
   */
  private sanitizeForSentry(info: any): Record<string, any> {
    const MAX_DEPTH = 3;
    const MAX_STRING_LENGTH = 1000;

    const sanitize = (obj: any, depth: number): any => {
      if (depth > MAX_DEPTH) return '[Max depth exceeded]';
      
      if (obj === null || obj === undefined) return obj;
      
      if (typeof obj === 'string') {
        return obj.length > MAX_STRING_LENGTH 
          ? obj.substring(0, MAX_STRING_LENGTH) + '...[truncated]' 
          : obj;
      }
      
      if (typeof obj === 'number' || typeof obj === 'boolean') return obj;
      
      if (typeof obj === 'function') return '[Function]';
      
      if (obj instanceof Error) {
        return {
          name: obj.name,
          message: obj.message?.substring(0, MAX_STRING_LENGTH),
          stack: obj.stack?.substring(0, MAX_STRING_LENGTH * 2),
        };
      }
      
      if (Array.isArray(obj)) {
        return obj.slice(0, 10).map(item => sanitize(item, depth + 1));
      }
      
      if (typeof obj === 'object') {
        const result: Record<string, any> = {};
        const keys = Object.keys(obj).slice(0, 20); // Limit keys
        for (const key of keys) {
          try {
            result[key] = sanitize(obj[key], depth + 1);
          } catch {
            result[key] = '[Serialization error]';
          }
        }
        return result;
      }
      
      return String(obj);
    };

    return sanitize(info, 0);
  }
}

export const logger = winston.createLogger({
  level: config.logLevel,
  format: logFormat,
  defaultMeta: { service: 'emotix-backend' },
  transports: [
    // Write all logs with level 'error' and below to error.log
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      maxsize: 5242880, // 5MB
      maxFiles: 5,
    }),
    // Write all logs to combined.log
    new winston.transports.File({
      filename: 'logs/combined.log',
      maxsize: 5242880, // 5MB
      maxFiles: 5,
    }),
    // Send errors to Sentry
    new SentryTransport({
      level: 'error',
    }) as any,
  ],
});

// If we're not in production, log to the console with colorized output
if (config.nodeEnv !== 'production') {
  logger.add(
    new winston.transports.Console({
      format: consoleFormat,
    })
  );
}

// Create a stream for Morgan HTTP logging
export const httpLogStream = {
  write: (message: string) => {
    logger.info(message.trim());
  },
};

export default logger;

