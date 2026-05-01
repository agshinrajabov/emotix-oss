import Queue from 'bull';
import { config } from '../config/env';
import { logger } from '../config/logger';

/**
 * Credit Scheduler Queue
 *
 * Three repeatable cron jobs:
 * 1. daily-bonus-reset: midnight UTC — reset daily bonus credits for all Free/Starter users
 * 2. topup-expiry-check: 1 AM UTC — expire top-up blocks past their 12-month expiry
 * 3. rollover-expiry-check: 2 AM UTC — expire rollover credits past their validity window
 */

export type CreditJobType = 'daily-bonus-reset' | 'topup-expiry-check' | 'rollover-expiry-check';

export interface CreditSchedulerJobData {
  type: CreditJobType;
}

export const creditSchedulerQueue = new Queue<CreditSchedulerJobData>(
  'credit-scheduler',
  {
    redis: {
      host: config.redis.host,
      port: config.redis.port,
    },
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: true,
      removeOnFail: false,
    },
  },
);

/**
 * Register repeatable cron jobs. Safe to call multiple times — Bull deduplicates by repeat key.
 */
export async function initCreditScheduler(): Promise<void> {
  // Daily bonus reset at midnight UTC
  await creditSchedulerQueue.add(
    { type: 'daily-bonus-reset' },
    { repeat: { cron: '0 0 * * *', tz: 'UTC' }, jobId: 'daily-bonus-reset' },
  );

  // Top-up expiry check at 1 AM UTC
  await creditSchedulerQueue.add(
    { type: 'topup-expiry-check' },
    { repeat: { cron: '0 1 * * *', tz: 'UTC' }, jobId: 'topup-expiry-check' },
  );

  // Rollover expiry check at 2 AM UTC
  await creditSchedulerQueue.add(
    { type: 'rollover-expiry-check' },
    { repeat: { cron: '0 2 * * *', tz: 'UTC' }, jobId: 'rollover-expiry-check' },
  );

  logger.info('Credit scheduler initialized with 3 cron jobs');
}

/**
 * Process credit scheduler jobs.
 * Must be called after database is connected.
 */
export function startCreditSchedulerWorker(): void {
  creditSchedulerQueue.process(async (job) => {
    const { type } = job.data;
    logger.info(`[CREDIT-SCHEDULER] Starting ${type} job`);

    // Lazy import to avoid circular dependency with database
    const { CreditService } = await import('../services/CreditService');

    switch (type) {
      case 'daily-bonus-reset': {
        const count = await CreditService.resetAllDailyBonuses();
        logger.info(`[CREDIT-SCHEDULER] Daily bonus reset complete`, { usersReset: count });
        return { usersReset: count };
      }
      case 'topup-expiry-check': {
        const expired = await CreditService.expireTopUps();
        logger.info(`[CREDIT-SCHEDULER] Top-up expiry check complete`, { creditsExpired: expired });
        return { creditsExpired: expired };
      }
      case 'rollover-expiry-check': {
        const count = await CreditService.expireRolloverCredits();
        logger.info(`[CREDIT-SCHEDULER] Rollover expiry check complete`, { usersAffected: count });
        return { usersAffected: count };
      }
      default:
        logger.warn(`[CREDIT-SCHEDULER] Unknown job type: ${type}`);
    }
  });

  creditSchedulerQueue.on('failed', (job, err) => {
    logger.error('[CREDIT-SCHEDULER] Job failed', {
      jobId: job?.id,
      type: job?.data?.type,
      error: err.message,
      attemptsMade: job?.attemptsMade,
    });
  });
}
