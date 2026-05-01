import Queue from 'bull';
import { config } from './env';
import { logger } from './logger';
import { startupApprovalQueue } from '../queues/startupApprovalQueue';

/**
 * Bull Queue Configuration
 * Manages background jobs for autonomous agents
 */

// Queue instances
export const backgroundAgentQueue = new Queue('background-agents', {
  redis: {
    host: config.redis.host,
    port: config.redis.port,
  },
  defaultJobOptions: {
    attempts: 3, // Retry failed jobs 3 times
    backoff: {
      type: 'exponential',
      delay: 2000, // 2s, 4s, 8s
    },
    removeOnComplete: 100, // Keep last 100 completed jobs
    removeOnFail: 500, // Keep last 500 failed jobs for debugging
  },
});

/**
 * Queue event handlers for monitoring
 */
backgroundAgentQueue.on('completed', (job, result) => {
  logger.info('Background agent job completed', {
    jobId: job.id,
    agentId: job.data.agentId,
    agentType: job.data.agentType,
    duration: Date.now() - job.timestamp,
    result: result?.summary,
  });
});

backgroundAgentQueue.on('failed', (job, err) => {
  logger.error('Background agent job failed', {
    jobId: job?.id,
    agentId: job?.data?.agentId,
    agentType: job?.data?.agentType,
    error: err.message,
    attempts: job?.attemptsMade,
  });
});

backgroundAgentQueue.on('stalled', (job) => {
  logger.warn('Background agent job stalled', {
    jobId: job.id,
    agentId: job.data.agentId,
  });
});

/**
 * Graceful shutdown
 */
export const closeQueues = async (): Promise<void> => {
  logger.info('Closing Bull queues...');
  await backgroundAgentQueue.close();
  await startupApprovalQueue.close();
  logger.info('Bull queues closed');
};

// Handle process termination
process.on('SIGTERM', closeQueues);
process.on('SIGINT', closeQueues);

export default backgroundAgentQueue;

