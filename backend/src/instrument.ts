import * as Sentry from '@sentry/node';
import { config } from './config/env';

/**
 * Initialize Sentry for error tracking and monitoring
 * Must be imported at the very top of the application
 */
// Only initialize Sentry if DSN is provided
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    
    // Environment
    environment: config.nodeEnv,
  
  // Setting this option to true will send default PII data to Sentry
  // For example, automatic IP address collection on events
  sendDefaultPii: true,
  
  // Performance Monitoring
  tracesSampleRate: config.nodeEnv === 'production' ? 0.1 : 1.0, // 10% in production, 100% in dev
  
  // Ignore common non-critical errors
  ignoreErrors: [
    'Non-Error promise rejection captured',
    'Network request failed',
    'Failed to fetch',
  ],
  
  // Release tracking
  release: process.env.SENTRY_RELEASE || `emotix-backend@${process.env.npm_package_version || '1.0.0'}`,
  
  // Integrations
  integrations: [
    // Enable HTTP calls tracing
    Sentry.httpIntegration({ tracing: true } as any),
    // Enable Express.js middleware
    Sentry.expressIntegration(),
  ],
  
  // Before send hook - filter sensitive data
  beforeSend(event, _hint) {
    // Remove sensitive headers
    if (event.request?.headers) {
      delete event.request.headers.authorization;
      delete event.request.headers.cookie;
    }
    
    // Remove sensitive environment variables
    if (event.contexts?.runtime?.env) {
      const env = event.contexts.runtime.env as Record<string, unknown>;
      delete env.JWT_SECRET;
      delete env.OPENAI_API_KEY;
      delete env.DB_PASSWORD;
      delete env.STRIPE_API_KEY;
      delete env.RESEND_API_KEY;
    }
    
    return event;
  },
  });
}

export default Sentry;

