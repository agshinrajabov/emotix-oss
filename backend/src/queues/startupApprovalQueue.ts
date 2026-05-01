import Queue from 'bull';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { emailService } from '../services/email/EmailService';

/**
 * Startup Approval Email Queue
 *
 * Handles delayed email delivery for the Emotix Startup Program.
 * Jobs are enqueued with a 5-minute delay to give admins an undo
 * window before the email is actually sent to the founder.
 *
 * NO default retries — each job is one-shot. If the email fails
 * after the delay fires, it will not be retried automatically.
 * The processor is wired in Phase 3 once EmailService methods exist.
 */

export interface StartupApprovalJobData {
  applicationId: string;
  founderEmail: string;
  founderName: string;
  startupName: string;
}

export const startupApprovalQueue = new Queue<StartupApprovalJobData>(
  'startup-approval-emails',
  {
    redis: {
      host: config.redis.host,
      port: config.redis.port,
    },
    defaultJobOptions: {
      attempts: 1, // One-shot — no automatic retries
      removeOnComplete: 100, // Keep last 100 completed jobs for audit
      removeOnFail: 500,     // Keep last 500 failed jobs for debugging
    },
  }
);

/**
 * Queue event handlers for monitoring
 */
startupApprovalQueue.on('completed', (job) => {
  logger.info('Startup approval email job completed', {
    jobId: job.id,
    applicationId: job.data.applicationId,
    founderEmail: job.data.founderEmail,
    startupName: job.data.startupName,
    duration: Date.now() - job.timestamp,
  });
});

startupApprovalQueue.on('failed', (job, err) => {
  logger.error('Startup approval email job failed', {
    jobId: job?.id,
    applicationId: job?.data?.applicationId,
    founderEmail: job?.data?.founderEmail,
    startupName: job?.data?.startupName,
    error: err.message,
    attempts: job?.attemptsMade,
  });
});

startupApprovalQueue.on('stalled', (job) => {
  logger.warn('Startup approval email job stalled', {
    jobId: job.id,
    applicationId: job.data.applicationId,
    founderEmail: job.data.founderEmail,
  });
});

/**
 * Queue processor — fires after the configured delay.
 * Builds the magic link and delivers the approval email.
 */
startupApprovalQueue.process(async (job) => {
  const { founderEmail, founderName, startupName, applicationId } = job.data;

  const magicLink = `${process.env.FRONTEND_URL}/auth?email=${encodeURIComponent(founderEmail)}&source=startup-program`;

  await emailService.sendStartupApprovedEmail({
    email: founderEmail,
    founderName,
    startupName,
    magicLink,
  });

  logger.info('Startup approval email delivered via queue', { applicationId, founderEmail });
});

export default startupApprovalQueue;
