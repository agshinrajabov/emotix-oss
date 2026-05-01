// ⚠️ CRITICAL: Import Sentry instrument FIRST, before anything else
import './instrument';

import 'reflect-metadata';
import http from 'http';
import Sentry from './instrument';
import { createApp } from './app';
import { config } from './config/env';
import { initializeDatabase } from './config/database';
import { initializeRedis } from './config/redis';
import { initializeWebSocket } from './websocket/WebSocketService';
import { startBroadcastLoop } from './services/SystemHealthService';
import { logger } from './config/logger';

/**
 * 🚨 CRITICAL: Global error handlers
 * Catch unhandled errors that would otherwise crash the server
 */
process.on('uncaughtException', (error: Error) => {
  logger.error('❌ UNCAUGHT EXCEPTION:', { error: error.message, stack: error.stack });
  Sentry.captureException(error, {
    level: 'fatal',
    tags: { type: 'uncaughtException' },
  });
  
  // Give Sentry time to send the error, then exit
  setTimeout(() => {
    logger.error('⚠️ Exiting due to uncaught exception...');
    process.exit(1); // PM2/Docker will restart the process
  }, 1000);
});

process.on('unhandledRejection', (reason: any, promise: Promise<any>) => {
  logger.error('❌ UNHANDLED REJECTION', { 
    reason: reason instanceof Error ? reason.message : String(reason),
    promise: String(promise),
  });
  Sentry.captureException(reason, {
    level: 'error',
    tags: { type: 'unhandledRejection' },
    extra: { promise: String(promise) },
  });
  
  // Don't exit on unhandled rejection, just log it
  // Most unhandled rejections are non-fatal
});

/**
 * Bootstrap the application
 */
const bootstrap = async (): Promise<void> => {
  try {
    // Only log startup in development, minimal in production
    if (config.nodeEnv !== 'production') {
      logger.info(`🚀 Starting Emotix Backend at ${new Date().toISOString()}...`);
    }

    // Initialize database
    await initializeDatabase();

    // ✅ PRODUCTION: Sync environment variables to GlobalSettings
    const { syncGlobalSettings } = await import('./scripts/syncGlobalSettings');
    await syncGlobalSettings();

    // 🌱 SEED: Default Workflows (silent in production)
    try {
        const { seedWorkflows } = await import('./scripts/seedWorkflows');
        await seedWorkflows();
    } catch (err) {
        // Only warn if not a "already exists" error
        if (config.nodeEnv !== 'production') {
          logger.warn('Failed to seed workflows', { err });
        }
    }

    // 🏷️ SEED: Default promo codes + sync pending (053-promo-code-system)
    try {
      const { PromoCodeService } = await import('./services/PromoCodeService');
      await PromoCodeService.seedDefaults();
      await PromoCodeService.syncPending();
    } catch (err) {
      logger.warn('Failed to seed/sync promo codes', { err });
    }

    // 📦 Initialize Card Type Registry (deliverable orchestration)
    const { initializeCardTypeRegistry } = await import('./config/card-type-definitions');
    initializeCardTypeRegistry();

    // 🔥 CRITICAL: Load and cache hybrid strategy for tools
    const { loadHybridStrategy } = await import('./utils/trackableOpenAI');
    await loadHybridStrategy();

    // 🔧 Validate tool schemas at startup (silent in production unless errors)
    try {
      const { validateAllToolSchemas } = await import('./scripts/validateToolSchemas');
      const { valid, results } = await validateAllToolSchemas();

      if (!valid) {
        const failedTools = results.filter(r => !r.valid);
        logger.warn('Tool schema validation issues detected', {
          failedTools: failedTools.map(t => t.toolName),
          totalIssues: failedTools.reduce((sum, t) => sum + t.errors.length, 0),
        });
      }
      // Don't log success in production - silent success is expected
    } catch (validationError) {
      // Only warn if there's an actual error
      logger.warn('Tool schema validation skipped', {
        error: validationError instanceof Error ? validationError.message : 'Unknown',
      });
    }

    // Initialize Redis
    await initializeRedis();

    // Register Bull queue processors (side-effect imports)
    // Must run after Redis is ready so the queue can connect.
    await import('./queues/blogScheduler');

    // Stripe is now a lazy singleton — no explicit initialization needed.
    // See utils/stripe.ts for the shared client.

    // Initialize background workers (only on instances with ENABLE_BG_WORKERS=true)
    if (config.enableBackgroundWorkers) {
      if (config.nodeEnv !== 'production') {
        logger.info('Starting background agent workers...');
      }
      await import('./workers/backgroundAgentWorker');

      // ✅ START AUTONOMOUS MODE (24/7 Background Orchestrator)
      const { BackgroundOrchestrator } = await import('./services/BackgroundOrchestrator');
      BackgroundOrchestrator.getInstance().start();
    }
    // Don't log when workers are disabled - that's the normal state

    // Start task recovery service (auto-resumes blocked tasks with network errors)
    const { TaskRecoveryService } = await import('./services/TaskRecoveryService');
    TaskRecoveryService.start();

    // Start AgentAction retry processor (retries failed AgentAction saves)
    const { startAgentActionRetryProcessor } = await import('./services/AgentActionService');
    startAgentActionRetryProcessor();

    // Start scheduler for weekly pulse generation
    const { schedulerService } = await import('./services/SchedulerService');
    schedulerService.start();

    // Credit scheduler: daily bonus reset, top-up expiry, rollover expiry (Bull cron jobs)
    const { initCreditScheduler, startCreditSchedulerWorker } = await import('./queues/creditScheduler');
    startCreditSchedulerWorker();
    await initCreditScheduler();

    // Create Express app
    const app = createApp();

    // Create HTTP server
    const server = http.createServer(app);
    
    // Attach error handler BEFORE calling listen
    server.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        logger.error(`❌ Port ${config.port} is already in use`);
        logger.error('💡 PM2 will retry automatically with exponential backoff');
        // Exit with code 1 - PM2 will handle the restart with exp_backoff_restart_delay
        process.exit(1);
      } else {
        logger.error('❌ Server error:', err);
        process.exit(1);
      }
    });

    // Start listening
    server.listen(config.port, '0.0.0.0', () => {
      // Single line startup message for production
      logger.info(`Server started on port ${config.port} (${config.nodeEnv})`);

      // Initialize WebSocket after successful bind
      const wsServer = initializeWebSocket(server);
      startBroadcastLoop(wsServer);
    });

    // Graceful shutdown
    const shutdown = async (): Promise<void> => {
      logger.info('\n🛑 Shutting down gracefully...');
      
      // Stop task recovery service
      const { TaskRecoveryService } = await import('./services/TaskRecoveryService');
      TaskRecoveryService.stop();

      // Stop AgentAction retry processor
      const { stopAgentActionRetryProcessor } = await import('./services/AgentActionService');
      stopAgentActionRetryProcessor();
      
      server.close(() => {
        logger.info('✅ HTTP server closed');
        process.exit(0);
      });

      // Force close after 30 seconds (increased from 10s)
      setTimeout(() => {
        logger.error('⚠️  Forcing shutdown after timeout...');
        process.exit(1);
      }, 30000);
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);

  } catch (error) {
    logger.error('❌ Failed to start server:', { 
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }
};

// Start the application
bootstrap();

