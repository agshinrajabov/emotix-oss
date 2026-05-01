import { AppDataSource } from '../config/database';
import {
  StartupApplication,
  ApplicationStatus,
  CreditGrantStatus,
  StartupStage,
  StartupIndustry,
  TeamSize,
  ReferralSource,
} from '../models/StartupApplication';
import { startupApprovalQueue } from '../queues/startupApprovalQueue';
import { CreditTransactionType } from '../models/CreditTransaction';
import { logger } from '../config/logger';

export class StartupApplicationService {
  private static get repo() {
    return AppDataSource.getRepository(StartupApplication);
  }

  /**
   * Find a single application by email address.
   * Used to enforce the one-application-per-email constraint before submission.
   */
  static async findByEmail(email: string): Promise<StartupApplication | null> {
    return this.repo.findOne({ where: { email } });
  }

  /**
   * Find a single application by its UUID primary key.
   * Used by review/approval flows that receive an application ID.
   */
  static async findById(id: string): Promise<StartupApplication | null> {
    return this.repo.findOne({ where: { id } });
  }

  /**
   * Paginated, filterable list of all applications for the admin dashboard.
   * Supports status filtering, full-text search across name/email/startupName,
   * configurable sort field and order, and standard limit/offset pagination.
   */
  static async findAll(filters: {
    status?: ApplicationStatus;
    search?: string;
    page?: number;
    limit?: number;
    sortBy?: 'createdAt' | 'startupName' | 'stage';
    order?: 'asc' | 'desc';
  }): Promise<{ data: StartupApplication[]; total: number }> {
    const {
      status,
      search,
      page = 1,
      limit = 50,
      sortBy = 'createdAt',
      order = 'desc',
    } = filters;

    const qb = this.repo
      .createQueryBuilder('app')
      .orderBy(`app.${sortBy}`, order.toUpperCase() as 'ASC' | 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (status) {
      qb.andWhere('app.status = :status', { status });
    }

    if (search) {
      qb.andWhere(
        '(app.startupName ILIKE :search OR app.email ILIKE :search OR app.founderName ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const [data, total] = await qb.getManyAndCount();

    return { data, total };
  }

  /**
   * Submit a new startup program application.
   * Enforces one-application-per-email: throws 'ALREADY_APPLIED' if a record
   * already exists for the provided email address.
   */
  static async submitApplication(data: {
    founderName: string;
    email: string;
    startupName: string;
    websiteUrl?: string;
    stage: StartupStage;
    industry: StartupIndustry;
    teamSize: TeamSize;
    description: string;
    challenge: string;
    referralSource: ReferralSource;
    submissionIp?: string;
  }): Promise<StartupApplication> {
    const existing = await this.findByEmail(data.email);
    if (existing) {
      throw new Error('ALREADY_APPLIED');
    }

    const application = this.repo.create({
      founderName: data.founderName,
      email: data.email,
      startupName: data.startupName,
      websiteUrl: data.websiteUrl ?? null,
      stage: data.stage,
      industry: data.industry,
      teamSize: data.teamSize,
      description: data.description,
      challenge: data.challenge,
      referralSource: data.referralSource,
      submissionIp: data.submissionIp ?? null,
      status: 'pending' as ApplicationStatus,
      creditGrantStatus: 'not_applicable' as CreditGrantStatus,
    });

    const saved = await this.repo.save(application);
    logger.info('Startup application submitted', {
      applicationId: saved.id,
      email: saved.email,
      startupName: saved.startupName,
      stage: saved.stage,
      submissionIp: saved.submissionIp,
    });
    return saved;
  }

  /**
   * Find an approved application with a pending credit grant for the given email.
   * Called by the user registration hook to detect whether a newly registered user
   * should receive startup program credits immediately after sign-up.
   */
  static async findPendingGrant(email: string): Promise<StartupApplication | null> {
    const result = await this.repo
      .createQueryBuilder('app')
      .where('app.email = :email', { email })
      .andWhere('app.status = :status', { status: 'approved' as ApplicationStatus })
      .andWhere('app.creditGrantStatus = :creditGrantStatus', {
        creditGrantStatus: 'pending' as CreditGrantStatus,
      })
      .getOne();
    if (result) {
      logger.info('Pending startup grant found at registration', { applicationId: result.id, email });
    }
    return result;
  }

  /**
   * Approve a startup program application.
   *
   * - Sets status to 'approved' and creditGrantStatus to 'pending'.
   * - Enqueues a delayed approval email job (5-minute undo window).
   * - If the founder already has a registered account, grants 300 credits immediately.
   *
   * Returns the saved application and the timestamp until which an undo is possible.
   */
  static async approveApplication(
    id: string,
    adminId: string,
    adminName: string,
  ): Promise<{ application: StartupApplication; canUndoUntil: Date }> {
    const application = await this.findById(id);
    if (!application) throw new Error('NOT_FOUND');
    if (application.status === 'approved') throw new Error('ALREADY_APPROVED');

    const now = new Date();
    application.status = 'approved' as ApplicationStatus;
    application.creditGrantStatus = 'pending' as CreditGrantStatus;
    application.approvedAt = now;
    application.reviewedAt = now;
    application.reviewedByAdminId = adminId;
    application.reviewedByAdminName = adminName;

    await AppDataSource.getRepository(StartupApplication).save(application);

    // Enqueue delayed email — 5 minutes gives admin time to undo before it fires.
    const job = await startupApprovalQueue.add(
      {
        applicationId: application.id,
        founderEmail: application.email,
        founderName: application.founderName,
        startupName: application.startupName,
      },
      { delay: 5 * 60 * 1000 },
    );

    application.pendingEmailJobId = String(job.id);
    await AppDataSource.getRepository(StartupApplication).save(application);

    // If the founder already has an account, grant credits without waiting for registration.
    const { User } = require('../models/User');
    const existingUser = await AppDataSource.getRepository(User).findOne({
      where: { email: application.email },
    });
    if (existingUser) {
      await this.grantCreditsToUser(application, existingUser.id);
    }

    const canUndoUntil = new Date(now.getTime() + 5 * 60 * 1000);
    logger.info('Startup application approved', {
      applicationId: id,
      adminId,
      adminName,
      jobId: application.pendingEmailJobId,
      existingUserFound: !!existingUser,
      canUndoUntil: canUndoUntil.toISOString(),
    });
    return { application, canUndoUntil };
  }

  /**
   * Reject a startup program application.
   *
   * - Sets status to 'rejected' and creditGrantStatus to 'not_applicable'.
   * - Records the optional rejection reason and reviewer metadata.
   * - Fires a rejection notification email in a non-blocking way.
   */
  static async rejectApplication(
    id: string,
    adminId: string,
    adminName: string,
    reason?: string,
  ): Promise<StartupApplication> {
    const application = await this.findById(id);
    if (!application) throw new Error('NOT_FOUND');

    const now = new Date();
    application.status = 'rejected' as ApplicationStatus;
    application.creditGrantStatus = 'not_applicable' as CreditGrantStatus;
    application.rejectionReason = reason ?? null;
    application.reviewedAt = now;
    application.reviewedByAdminId = adminId;
    application.reviewedByAdminName = adminName;

    await AppDataSource.getRepository(StartupApplication).save(application);

    logger.info('Startup application rejected', {
      applicationId: id,
      adminId,
      adminName,
      hasReason: !!reason,
    });

    // Send rejection email immediately — non-blocking so the route responds fast.
    const { emailService } = require('./email/EmailService');
    emailService
      .sendStartupRejectedEmail({
        email: application.email,
        founderName: application.founderName,
        startupName: application.startupName,
      })
      .catch((err: Error) => {
        const { logger } = require('../config/logger');
        logger.error('Failed to send rejection email', {
          applicationId: id,
          error: err.message,
        });
      });

    return application;
  }

  /**
   * Undo a pending approval within the 5-minute undo window.
   *
   * - Validates that the application is approved and the window has not expired.
   * - Cancels the queued approval email job so the founder never receives it.
   * - Resets the application back to 'pending' status.
   *
   * Throws 'UNDO_EXPIRED' if more than 5 minutes have passed since approval.
   */
  static async undoApproval(id: string): Promise<StartupApplication> {
    const application = await this.findById(id);
    if (!application) throw new Error('NOT_FOUND');
    if (application.status !== 'approved') throw new Error('NOT_APPLICABLE');

    const approvedAt = application.approvedAt ? new Date(application.approvedAt) : null;
    if (!approvedAt || Date.now() - approvedAt.getTime() > 5 * 60 * 1000) {
      throw new Error('UNDO_EXPIRED');
    }

    // Cancel the queued email job before it fires.
    if (application.pendingEmailJobId) {
      const job = await startupApprovalQueue.getJob(application.pendingEmailJobId);
      if (job) await job.remove();
    }

    application.status = 'pending' as ApplicationStatus;
    application.creditGrantStatus = 'not_applicable' as CreditGrantStatus;
    application.pendingEmailJobId = null;
    application.approvedAt = null;
    application.reviewedAt = null;
    application.reviewedByAdminId = null;
    application.reviewedByAdminName = null;

    const result = await AppDataSource.getRepository(StartupApplication).save(application);
    logger.info('Startup application approval undone', { applicationId: id });
    return result;
  }

  /**
   * Grant 300 startup program credits to a registered user.
   *
   * - Calls CreditService.addCredits with type 'bonus' and a descriptive source tag.
   * - Updates creditGrantStatus to 'granted' and records the linked userId.
   *
   * Safe to call both from the approve flow (existing user) and the
   * registration hook (user just signed up).
   */
  static async grantCreditsToUser(
    application: StartupApplication,
    userId: string,
  ): Promise<void> {
    const { CreditService } = require('./CreditService');
    await CreditService.addCredits({
      userId,
      amount: 300,
      type: 'bonus' as CreditTransactionType,
      description: 'Emotix for Startups Program',
      metadata: { source: 'startup_program', applicationId: application.id },
    });

    application.creditGrantStatus = 'granted' as CreditGrantStatus;
    application.linkedUserId = userId;
    await AppDataSource.getRepository(StartupApplication).save(application);
    logger.info('Startup program credits granted', {
      applicationId: application.id,
      userId,
      amount: 300,
    });
  }
}
