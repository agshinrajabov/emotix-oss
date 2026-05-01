import Queue from 'bull';
import { config } from '../config/env';
import { logger } from '../config/logger';

/**
 * Blog Scheduler Queue
 *
 * Handles delayed publish jobs for scheduled blog posts.
 * Each job is keyed by postId (jobId = postId) so that re-scheduling
 * the same post replaces the previous pending job.
 *
 * Jobs fire once at the specified delay and are not retried.
 * Completed and failed jobs are kept for audit purposes.
 */

export interface BlogSchedulerJobData {
  postId: string;
}

export const blogSchedulerQueue = new Queue<BlogSchedulerJobData>(
  'blog-scheduler',
  {
    redis: {
      host: config.redis.host,
      port: config.redis.port,
    },
    defaultJobOptions: {
      attempts: 1,              // One-shot — scheduled publishes are not retried
      removeOnComplete: 200,    // Keep last 200 completed jobs for audit
      removeOnFail: 500,        // Keep last 500 failed jobs for debugging
    },
  },
);

/**
 * Queue event handlers for observability.
 */
blogSchedulerQueue.on('completed', (job) => {
  logger.info('Blog scheduler job completed', {
    jobId: job.id,
    postId: job.data.postId,
    duration: Date.now() - job.timestamp,
  });
});

blogSchedulerQueue.on('failed', (job, err) => {
  logger.error('Blog scheduler job failed', {
    jobId: job?.id,
    postId: job?.data?.postId,
    error: err.message,
    attempts: job?.attemptsMade,
  });
});

blogSchedulerQueue.on('stalled', (job) => {
  logger.warn('Blog scheduler job stalled', {
    jobId: job.id,
    postId: job.data.postId,
  });
});

/**
 * Queue processor — fires at the scheduled delay.
 * Uses a dynamic import to avoid a circular dependency between
 * BlogService and blogSchedulerQueue.
 */
blogSchedulerQueue.process(async (job) => {
  const { BlogService } = await import('../services/BlogService');
  await BlogService.publishScheduled(job.data.postId);
});

export default blogSchedulerQueue;
