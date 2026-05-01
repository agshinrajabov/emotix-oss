import 'reflect-metadata';
import { config } from './config/env';
import { initializeDatabase } from './config/database';
import { initializeRedis } from './config/redis';
import { logger } from './config/logger';
import './queue/worker'; // Initialize queue workers

/**
 * Background Worker Process
 * Handles async tasks like agent processing
 */

const startWorker = async (): Promise<void> => {
  try {
    logger.info('🚀 Starting Emotix Worker...');

    // Initialize database
    await initializeDatabase();

    // Initialize Redis
    await initializeRedis();

    logger.info('✅ Worker is ready and processing jobs');
    logger.info(`📍 Environment: ${config.nodeEnv}`);

  } catch (error) {
    logger.error('❌ Failed to start worker', { error });
    process.exit(1);
  }
};

// Start the worker
startWorker();

// Graceful shutdown
const shutdown = async (): Promise<void> => {
  logger.info('🛑 Worker shutting down gracefully...');
  process.exit(0);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

