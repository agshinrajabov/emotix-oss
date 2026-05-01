import Redis from 'ioredis';
import { config } from './env';
import { logger } from './logger';

export const redis = new Redis({
  host: config.redis.host,
  port: config.redis.port,
  retryStrategy: (times: number) => {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
});

redis.on('connect', () => {
  logger.info('✅ Redis connection established');
});

redis.on('error', (err: Error) => {
  logger.error('❌ Redis connection error:', { error: err.message });
});

export const initializeRedis = async (): Promise<void> => {
  try {
    await redis.ping();
    logger.info('✅ Redis is ready');
  } catch (error) {
    logger.error('❌ Redis initialization failed:', { 
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }
};

