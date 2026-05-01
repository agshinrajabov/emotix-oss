/**
 * SchedulerService
 *
 * Handles scheduled tasks using node-cron.
 * Currently runs:
 * - User Purge (Daily at 2:00 AM UTC)
 *
 * DISABLED (user-facing email crons):
 * - Weekly Pulse Generation
 * - Competitor Monitoring
 * - SEO Monitoring
 * - CARE Cycle
 */

import cron from 'node-cron';
import { AppDataSource } from '../config/database';
import { logger } from '../config/logger';
import { Project } from '../models/Project';
import { PulseGeneratorService } from './PulseGeneratorService';
import { competitorMonitoringService } from './CompetitorMonitoringService';
import { seoMonitoringService } from './SEOMonitoringService';
import { autonomousCAREService } from './AutonomousCAREService';
import { User } from '../models/User';
import { UserManagementService } from './superadmin/UserManagementService';
import { ValidationReport } from '../models/ValidationReport';
import { onboardingDripService } from './OnboardingDripService';

export class SchedulerService {
  private pulseService: PulseGeneratorService;
  private projectRepo = AppDataSource.getRepository(Project);
  private isRunning = false;

  constructor() {
    this.pulseService = new PulseGeneratorService();
  }

  /**
   * Start all scheduled jobs
   */
  start(): void {
    if (this.isRunning) {
      logger.warn('Scheduler already running');
      return;
    }

    logger.info('🕐 Starting scheduler service...');

    // 🗑️ User Purge - Daily at 2:00 AM UTC (purge soft-deleted users after 30 days)
    cron.schedule('0 2 * * *', async () => {
      logger.info('⏰ Running user purge job');
      await this.runUserPurge();
    }, {
      timezone: 'UTC',
    });

    // 🔄 Milestone Re-Validation Check — Daily at 3:00 AM UTC
    cron.schedule('0 3 * * *', async () => {
      logger.info('Running milestone re-validation check');
      await this.runMilestoneRevalidation();
    }, {
      timezone: 'UTC',
    });

    // 📧 Onboarding Drip Emails — DISABLED (0% open rate, list not engaged)
    // cron.schedule('0 10 * * *', async () => {
    //   logger.info('Running onboarding drip email job');
    //   try {
    //     const result = await onboardingDripService.processOnboardingDrips();
    //     logger.info('Onboarding drip job complete', result);
    //   } catch (err) {
    //     logger.error('Onboarding drip job failed', { error: err instanceof Error ? err.message : 'Unknown' });
    //   }
    // }, {
    //   timezone: 'UTC',
    // });

    this.isRunning = true;
    logger.info('✅ Scheduler service started');
    logger.info('   └─ User Purge: Daily at 2:00 AM UTC');
    logger.info('   └─ Milestone Re-Validation: Daily at 3:00 AM UTC');
  }

  /**
   * Generate weekly pulses for all active projects (batched with concurrency limit)
   */
  private async runWeeklyPulseGeneration(): Promise<{ success: number; errors: number }> {
    const startTime = Date.now();
    let successCount = 0;
    let errorCount = 0;

    try {
      // Get all active projects
      const projects = await this.projectRepo.find({
        where: { status: 'active' },
        relations: ['workspace'],
      });

      logger.info(`📋 Found ${projects.length} active projects for pulse generation`);

      // Process in batches of 5 for parallel execution with concurrency limit
      const BATCH_SIZE = 5;
      for (let i = 0; i < projects.length; i += BATCH_SIZE) {
        const batch = projects.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(
          batch.map(p => this.pulseService.generateWeeklyPulse(p.id))
        );
        results.forEach((r, idx) => {
          if (r.status === 'fulfilled') {
            successCount++;
          } else {
            errorCount++;
            logger.error(`Failed to generate pulse for project ${batch[idx].id}`, {
              projectId: batch[idx].id,
              projectName: batch[idx].name,
              error: r.reason instanceof Error ? r.reason.message : 'Unknown',
            });
          }
        });
      }

      const duration = Date.now() - startTime;
      logger.info('🏁 Weekly pulse generation completed', {
        total: projects.length,
        success: successCount,
        errors: errorCount,
        durationMs: duration,
      });

    } catch (error) {
      logger.error('Failed to run weekly pulse generation job', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }

    return { success: successCount, errors: errorCount };
  }

  /**
   * 🔍 Run competitor monitoring for all projects
   */
  private async runCompetitorMonitoring(): Promise<void> {
    try {
      const result = await competitorMonitoringService.runScheduledMonitoring();
      logger.info('🏁 Competitor monitoring completed', result);
    } catch (error) {
      logger.error('Failed to run competitor monitoring', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  /**
   * 📊 Run SEO monitoring for all deployed projects
   */
  private async runSEOMonitoring(): Promise<void> {
    try {
      const result = await seoMonitoringService.runScheduledMonitoring();
      logger.info('🏁 SEO monitoring completed', result);
    } catch (error) {
      logger.error('Failed to run SEO monitoring', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  /**
   * Manually trigger weekly pulse generation (for testing)
   */
  async triggerWeeklyPulseNow(): Promise<{ success: number; errors: number }> {
    logger.info('🔄 Manually triggering weekly pulse generation');
    return await this.runWeeklyPulseGeneration();
  }

  /**
   * Manually trigger competitor monitoring (for testing)
   */
  async triggerCompetitorMonitoringNow(): Promise<{ projectsMonitored: number; changesFound: number }> {
    logger.info('🔄 Manually triggering competitor monitoring');
    return await competitorMonitoringService.runScheduledMonitoring();
  }

  /**
   * Manually trigger SEO monitoring (for testing)
   */
  async triggerSEOMonitoringNow(): Promise<{ projectsAnalyzed: number; issuesFound: number }> {
    logger.info('🔄 Manually triggering SEO monitoring');
    return await seoMonitoringService.runScheduledMonitoring();
  }

  /**
   * 🤖 Run CARE cycle for all active projects
   */
  private async runCARECycle(): Promise<void> {
    try {
      const result = await autonomousCAREService.runGlobalCARECycle();
      logger.info('🏁 CARE cycle completed', result);
    } catch (error) {
      logger.error('Failed to run CARE cycle', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  /**
   * Manually trigger CARE cycle (for testing)
   */
  async triggerCARECycleNow(): Promise<{
    projectsProcessed: number;
    totalAutoExecuted: number;
    totalSuggested: number;
  }> {
    logger.info('🔄 Manually triggering CARE cycle');
    return await autonomousCAREService.runGlobalCARECycle();
  }

  /**
   * 🗑️ Purge soft-deleted users after 30 days
   */
  private async runUserPurge(): Promise<void> {
    const startTime = Date.now();
    let purgedCount = 0;
    let errorCount = 0;

    try {
      const userRepo = AppDataSource.getRepository(User);

      // Find users deleted 30+ days ago
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      const usersToDelete = await userRepo
        .createQueryBuilder('user')
        .where('user.deletedAt IS NOT NULL')
        .andWhere('user.deletedAt <= :thirtyDaysAgo', { thirtyDaysAgo })
        .getMany();

      logger.info(`🗑️ Found ${usersToDelete.length} users to permanently delete`);

      // Permanently delete each user
      for (const user of usersToDelete) {
        try {
          // Use system/scheduler as adminId for automated purges
          const SYSTEM_ADMIN_ID = 'system-scheduler';
          await UserManagementService.permanentlyDeleteUser(user.id, SYSTEM_ADMIN_ID, {
            ip: 'scheduler',
            userAgent: 'Automated-Purge-Job',
          });
          purgedCount++;

          // Small delay to avoid overwhelming the database
          await new Promise(resolve => setTimeout(resolve, 200));
        } catch (error) {
          errorCount++;
          logger.error(`Failed to purge user ${user.id}`, {
            userId: user.id,
            email: user.email,
            deletedAt: user.deletedAt,
            error: error instanceof Error ? error.message : 'Unknown',
          });
        }
      }

      const duration = Date.now() - startTime;
      logger.info('🏁 User purge completed', {
        total: usersToDelete.length,
        purged: purgedCount,
        errors: errorCount,
        durationMs: duration,
      });

    } catch (error) {
      logger.error('Failed to run user purge job', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  /**
   * Manually trigger user purge (for testing)
   */
  async triggerUserPurgeNow(): Promise<{ purged: number; errors: number }> {
    logger.info('🔄 Manually triggering user purge');
    await this.runUserPurge();
    return { purged: 0, errors: 0 }; // Stats tracked in logs
  }

  /**
   * 🔄 Check for projects needing milestone re-validation (7d, 30d, 90d post-launch)
   */
  private async runMilestoneRevalidation(): Promise<void> {
    try {
      const projects = await this.projectRepo
        .createQueryBuilder('project')
        .where("project.\"lifecycleStatus\"->'launch'->>'completed' = 'true'")
        .getMany();

      logger.info('Milestone re-validation: checking projects', { count: projects.length });

      const reportRepo = AppDataSource.getRepository(ValidationReport);
      const milestones = [7, 30, 90];

      for (const project of projects) {
        const launchDate = project.lifecycleStatus?.launch?.completedAt;
        if (!launchDate) continue;

        const launched = new Date(launchDate);
        const now = new Date();
        const daysSinceLaunch = Math.floor((now.getTime() - launched.getTime()) / (1000 * 60 * 60 * 24));

        for (const milestone of milestones) {
          // Check if we are within the milestone day (exact day match)
          if (daysSinceLaunch !== milestone) continue;

          // Check if we already did a re-validation for this milestone window
          const existingRevalidation = await reportRepo
            .createQueryBuilder('report')
            .where('report.projectId = :projectId', { projectId: project.id })
            .andWhere('report.isRevalidation = true')
            .andWhere('report.createdAt >= :from', { from: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000) })
            .getCount();

          if (existingRevalidation > 0) continue;

          logger.info('Triggering milestone re-validation', {
            projectId: project.id,
            daysSinceLaunch,
            milestone,
          });

          // Find the original report to base re-validation on
          const originalReport = await reportRepo.findOne({
            where: { projectId: project.id, status: 'completed' as any, isRevalidation: false },
            order: { createdAt: 'DESC' },
          });

          if (!originalReport) continue;

          // Create the re-validation report
          const revalidationReport = reportRepo.create({
            projectId: project.id,
            workspaceId: originalReport.workspaceId,
            userId: originalReport.userId,
            ideaDescription: originalReport.ideaDescription,
            status: 'running' as any,
            isRevalidation: true,
            parentReportId: originalReport.id,
            previousScore: originalReport.overallScore,
            version: (originalReport.version || 1) + 1,
          });
          const saved = await reportRepo.save(revalidationReport);

          // Trigger validation in background
          try {
            const { executeMarketValidation } = await import('../tools/marketValidationTool');
            executeMarketValidation({
              ideaDescription: originalReport.ideaDescription,
              _workflowContext: {
                projectId: project.id,
                workspaceId: originalReport.workspaceId,
              },
            }).then(async (result) => {
              try {
                const data = JSON.parse(result);
                if (data && !data.error && data.overallScore !== undefined) {
                  await reportRepo.update(saved.id, {
                    status: 'completed',
                    overallScore: data.overallScore,
                    overallLabel: data.overallLabel,
                    scores: data.scores,
                    recommendations: data.recommendations,
                    evidenceStats: data.evidenceStats,
                    searchQueries: data.searchQueries,
                    executionTimeMs: data.executionTimeMs,
                  });
                } else {
                  await reportRepo.update(saved.id, { status: 'failed' });
                }
              } catch {
                await reportRepo.update(saved.id, { status: 'failed' });
              }
            }).catch(async () => {
              await reportRepo.update(saved.id, { status: 'failed' });
            });
          } catch (e) {
            logger.error('Failed to trigger milestone re-validation', {
              projectId: project.id,
              error: e instanceof Error ? e.message : 'Unknown',
            });
            await reportRepo.update(saved.id, { status: 'failed' });
          }
        }
      }
    } catch (error) {
      logger.error('Milestone re-validation check failed', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  /**
   * Manually trigger milestone re-validation check (for testing)
   */
  async triggerMilestoneRevalidationNow(): Promise<void> {
    logger.info('🔄 Manually triggering milestone re-validation check');
    await this.runMilestoneRevalidation();
  }
}

// Singleton instance
export const schedulerService = new SchedulerService();

