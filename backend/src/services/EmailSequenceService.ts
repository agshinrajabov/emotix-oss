/**
 * EmailSequenceService
 *
 * Manages post-validation email sequences with smart content adaptation.
 * Uses Bull for scheduling delayed email sends.
 *
 * Lifecycle:
 * 1. Validation completes → startPostValidationSequence()
 * 2. Creates EmailSequence record + 4 delayed Bull jobs
 * 3. Each job: checks status, adapts content, sends via Resend, updates stepHistory
 * 4. After step 4 → status='completed'
 * 5. Unsubscribe → status='opted_out', removes pending jobs
 */

import Queue from 'bull';
import crypto from 'crypto';
import { AppDataSource } from '../config/database';
import { EmailSequence, EmailSequenceStatus } from '../models/EmailSequence';
import { User } from '../models/User';
import { Project } from '../models/Project';
import { ProjectDeployment } from '../models/ProjectDeployment';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { emailService } from './email/EmailService';

// ---------- HMAC Token Helpers ----------

const HMAC_SECRET = process.env.EMAIL_HMAC_SECRET || process.env.JWT_SECRET || 'emotix-email-hmac-secret';

function generateUnsubscribeToken(userId: string, sequenceType: string): string {
  const payload = `${userId}:${sequenceType}:${Date.now()}`;
  const hmac = crypto.createHmac('sha256', HMAC_SECRET).update(payload).digest('hex');
  return Buffer.from(`${payload}:${hmac}`).toString('base64url');
}

function verifyUnsubscribeToken(token: string): { userId: string; sequenceType: string } | null {
  try {
    const decoded = Buffer.from(token, 'base64url').toString();
    const parts = decoded.split(':');
    if (parts.length < 4) return null;

    const userId = parts[0];
    const sequenceType = parts[1];
    const timestamp = parts[2];
    const receivedHmac = parts.slice(3).join(':');

    const expectedHmac = crypto
      .createHmac('sha256', HMAC_SECRET)
      .update(`${userId}:${sequenceType}:${timestamp}`)
      .digest('hex');

    if (receivedHmac !== expectedHmac) return null;

    // Token valid for 90 days
    const age = Date.now() - parseInt(timestamp);
    if (age > 90 * 24 * 60 * 60 * 1000) return null;

    return { userId, sequenceType };
  } catch {
    return null;
  }
}

// ---------- Bull Queue ----------

export const emailSequenceQueue = new Queue('email-sequences', {
  redis: {
    host: config.redis.host,
    port: config.redis.port,
  },
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: 50,
    removeOnFail: 200,
  },
});

// ---------- Email Templates ----------

function buildUnsubscribeUrl(userId: string, sequenceType: string): string {
  const token = generateUnsubscribeToken(userId, sequenceType);
  const frontendUrl = process.env.FRONTEND_URL || 'https://app.emotix.app';
  return `${process.env.BACKEND_URL || 'https://api.emotix.app'}/api/email/unsubscribe/${token}`;
}

function emailStep1(projectName: string, unsubUrl: string): { subject: string; html: string } {
  return {
    subject: `Your research is ready — ${projectName}`,
    html: `<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#0f1013">
      <h2>Your research for ${projectName} is complete!</h2>
      <p>Your AI team has finished validating your idea. Here's what's ready:</p>
      <ul>
        <li><strong>Competitor Analysis</strong> — See how you stack up</li>
        <li><strong>Market Research</strong> — Size, trends, and opportunities</li>
        <li><strong>Landing Page</strong> — Live and ready to share</li>
      </ul>
      <p><a href="${process.env.FRONTEND_URL}/dashboard" style="display:inline-block;padding:10px 24px;background:#6172f3;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">View Your Results</a></p>
      <p style="font-size:12px;color:#78716c;margin-top:24px"><a href="${unsubUrl}" style="color:#78716c">Unsubscribe</a></p>
    </div>`,
  };
}

function emailStep2(projectName: string, hasDeployment: boolean, unsubUrl: string): { subject: string; html: string } {
  const content = hasDeployment
    ? `<p>Great news — your landing page for <strong>${projectName}</strong> is live! Here are 3 quick ways to drive traffic:</p>
       <ol><li>Share on Product Hunt / Indie Hackers</li><li>Post on LinkedIn with your story</li><li>Run a small social ad ($20-50)</li></ol>`
    : `<p>Your landing page for <strong>${projectName}</strong> needs visitors! The first step is to share it.</p>
       <p><a href="${process.env.FRONTEND_URL}/dashboard" style="display:inline-block;padding:10px 24px;background:#6172f3;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Get Your Share Link</a></p>`;

  return {
    subject: hasDeployment
      ? `Your ${projectName} landing page is live — time for traffic!`
      : `Share your ${projectName} landing page`,
    html: `<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#0f1013">
      <h2>Step 2: Drive Traffic</h2>
      ${content}
      <p style="font-size:12px;color:#78716c;margin-top:24px"><a href="${unsubUrl}" style="color:#78716c">Unsubscribe</a></p>
    </div>`,
  };
}

function emailStep3(projectName: string, visitors: number | null, unsubUrl: string): { subject: string; html: string } {
  const content = visitors && visitors > 0
    ? `<p>Your landing page has received <strong>${visitors} visitors</strong> this week! Here's what to focus on next:</p>
       <ul><li>Check your conversion rate in the analytics dashboard</li><li>Identify top referral sources</li><li>Optimize for mobile visitors</li></ul>`
    : `<p>Your ${projectName} landing page hasn't received visitors yet. That's OK — here are some quick wins:</p>
       <ul><li>Share in relevant communities</li><li>Ask 10 friends to visit and give feedback</li><li>Post a short demo video on social</li></ul>`;

  return {
    subject: visitors && visitors > 0
      ? `Week 1 analytics: ${visitors} visitors for ${projectName}`
      : `Get your first visitors for ${projectName}`,
    html: `<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#0f1013">
      <h2>Your First Week</h2>
      ${content}
      <p><a href="${process.env.FRONTEND_URL}/dashboard" style="display:inline-block;padding:10px 24px;background:#6172f3;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">View Analytics</a></p>
      <p style="font-size:12px;color:#78716c;margin-top:24px"><a href="${unsubUrl}" style="color:#78716c">Unsubscribe</a></p>
    </div>`,
  };
}

function emailStep4(projectName: string, unsubUrl: string): { subject: string; html: string } {
  return {
    subject: `Ready for the next step with ${projectName}?`,
    html: `<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#0f1013">
      <h2>What's Next?</h2>
      <p>You've spent 2 weeks validating <strong>${projectName}</strong>. Here are your next moves:</p>
      <ul>
        <li><strong>Generate a Pitch Deck</strong> — one click from your dashboard</li>
        <li><strong>Re-validate with updates</strong> — refine your positioning and see what changes</li>
        <li><strong>Interview Guide</strong> — AI-generated questions to validate with real users</li>
      </ul>
      <p><a href="${process.env.FRONTEND_URL}/dashboard" style="display:inline-block;padding:10px 24px;background:#6172f3;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Continue Building</a></p>
      <p style="font-size:12px;color:#78716c;margin-top:24px"><a href="${unsubUrl}" style="color:#78716c">Unsubscribe</a></p>
    </div>`,
  };
}

// ---------- Service ----------

export class EmailSequenceService {
  private sequenceRepo = AppDataSource.getRepository(EmailSequence);
  private userRepo = AppDataSource.getRepository(User);
  private projectRepo = AppDataSource.getRepository(Project);
  private deploymentRepo = AppDataSource.getRepository(ProjectDeployment);

  /**
   * Start a post-validation email sequence for a user+project.
   */
  async startPostValidationSequence(userId: string, projectId: string): Promise<EmailSequence | null> {
    // Check opt-out
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.emailSequenceOptOut) {
      logger.info('Email sequence skipped: user opted out', { userId });
      return null;
    }

    // Check if sequence already exists
    const existing = await this.sequenceRepo.findOne({
      where: { userId, projectId, sequenceType: 'post_validation' as any },
    });
    if (existing) {
      logger.info('Email sequence already exists', { userId, projectId });
      return existing;
    }

    // Create sequence
    const sequence = this.sequenceRepo.create({
      userId,
      projectId,
      sequenceType: 'post_validation',
      status: 'active',
      currentStep: 0,
      totalSteps: 4,
      startedAt: new Date(),
    });
    await this.sequenceRepo.save(sequence);

    // Schedule 4 jobs: immediate, +3d, +7d, +14d
    const delays = [0, 3 * 86400000, 7 * 86400000, 14 * 86400000];
    for (let step = 1; step <= 4; step++) {
      await emailSequenceQueue.add(
        { sequenceId: sequence.id, step },
        { delay: delays[step - 1], jobId: `${sequence.id}-step-${step}` }
      );
    }

    logger.info('Email sequence started', { sequenceId: sequence.id, userId, projectId });
    return sequence;
  }

  /**
   * Process an email step (called by Bull queue worker).
   */
  async processEmailStep(sequenceId: string, step: number): Promise<void> {
    const sequence = await this.sequenceRepo.findOne({ where: { id: sequenceId } });
    if (!sequence) return;

    // Skip if opted out, cancelled, or completed
    if (['opted_out', 'cancelled', 'completed'].includes(sequence.status)) {
      logger.info('Email step skipped: sequence not active', { sequenceId, step, status: sequence.status });
      return;
    }

    const user = await this.userRepo.findOne({ where: { id: sequence.userId } });
    const project = await this.projectRepo.findOne({ where: { id: sequence.projectId } });
    if (!user || !project) return;

    const unsubUrl = buildUnsubscribeUrl(user.id, sequence.sequenceType);
    const projectName = project.name;

    let emailContent: { subject: string; html: string };

    switch (step) {
      case 1:
        emailContent = emailStep1(projectName, unsubUrl);
        break;
      case 2: {
        const deployment = await this.deploymentRepo.findOne({
          where: { projectId: project.id, status: 'live' as any },
        });
        emailContent = emailStep2(projectName, !!deployment, unsubUrl);
        break;
      }
      case 3: {
        const deployment = await this.deploymentRepo.findOne({
          where: { projectId: project.id, analyticsEnabled: true },
        });
        const visitors = deployment?.totalLifetimeVisitors || null;
        emailContent = emailStep3(projectName, visitors, unsubUrl);
        break;
      }
      case 4:
        emailContent = emailStep4(projectName, unsubUrl);
        break;
      default:
        return;
    }

    try {
      await emailService.sendRawEmail(user.email, emailContent.subject, emailContent.html);

      // Update step history
      const history = [...(sequence.stepHistory || [])];
      history.push({
        step,
        sentAt: new Date().toISOString(),
        openedAt: null,
        clickedAt: null,
        bouncedAt: null,
        emailSubject: emailContent.subject,
      });

      sequence.stepHistory = history;
      sequence.currentStep = step;
      sequence.engagementStats = {
        ...sequence.engagementStats,
        sent: (sequence.engagementStats?.sent || 0) + 1,
      };

      if (step === 4) {
        sequence.status = 'completed';
        sequence.completedAt = new Date();
      } else {
        sequence.nextScheduledSendAt = new Date(
          Date.now() + (step === 1 ? 3 : step === 2 ? 4 : 7) * 86400000
        );
      }

      await this.sequenceRepo.save(sequence);
      logger.info('Email step sent', { sequenceId, step, email: user.email });
    } catch (error) {
      logger.error('Failed to send email step', {
        sequenceId,
        step,
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  /**
   * Handle unsubscribe from token.
   */
  async handleUnsubscribe(token: string): Promise<{ success: boolean; sequenceType?: string }> {
    const parsed = verifyUnsubscribeToken(token);
    if (!parsed) return { success: false };

    const { userId, sequenceType } = parsed;

    // Update all matching sequences
    await this.sequenceRepo
      .createQueryBuilder()
      .update()
      .set({ status: 'opted_out' as EmailSequenceStatus, optedOutAt: new Date() })
      .where('userId = :userId AND sequenceType = :sequenceType AND status = :status', {
        userId,
        sequenceType,
        status: 'active',
      })
      .execute();

    // Update user opt-out column
    if (sequenceType === 'post_validation') {
      await this.userRepo.update(userId, { emailSequenceOptOut: true });
    } else if (sequenceType === 'weekly_digest') {
      await this.userRepo.update(userId, { weeklyDigestOptOut: true });
    }

    // Remove pending jobs for this user's sequences
    const sequences = await this.sequenceRepo.find({
      where: { userId, sequenceType: sequenceType as any },
    });
    for (const seq of sequences) {
      for (let step = 1; step <= 4; step++) {
        const job = await emailSequenceQueue.getJob(`${seq.id}-step-${step}`);
        if (job) await job.remove();
      }
    }

    logger.info('User unsubscribed', { userId, sequenceType });
    return { success: true, sequenceType };
  }

  /**
   * Get sequences for a user.
   */
  async getSequences(userId: string, filters: { status?: string; projectId?: string } = {}) {
    const qb = this.sequenceRepo
      .createQueryBuilder('s')
      .innerJoin(Project, 'p', 'p.id = s.projectId')
      .addSelect('p.name', 'projectName')
      .where('s.userId = :userId', { userId });

    if (filters.status) qb.andWhere('s.status = :status', { status: filters.status });
    if (filters.projectId) qb.andWhere('s.projectId = :projectId', { projectId: filters.projectId });

    const raw = await qb.orderBy('s.createdAt', 'DESC').getRawAndEntities();
    return raw.entities.map((seq, i) => ({
      ...seq,
      projectName: raw.raw[i]?.projectName || 'Unknown',
    }));
  }

  /**
   * Get sequence detail by ID.
   */
  async getSequenceDetail(sequenceId: string): Promise<EmailSequence | null> {
    return this.sequenceRepo.findOne({ where: { id: sequenceId } });
  }
}

export const emailSequenceService = new EmailSequenceService();

// ---------- Queue Processor ----------

emailSequenceQueue.process(async (job) => {
  const { sequenceId, step } = job.data;
  await emailSequenceService.processEmailStep(sequenceId, step);
});

emailSequenceQueue.on('failed', (job, err) => {
  logger.error('Email sequence job failed', {
    jobId: job?.id,
    data: job?.data,
    error: err.message,
  });
});
