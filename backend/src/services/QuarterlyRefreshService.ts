/**
 * QuarterlyRefreshService
 *
 * Auto-refreshes market research quarterly for active projects.
 * Compares new findings with previous deliverables and annotates changes.
 *
 * Cron: 1st of every 3rd month, 10 AM UTC
 */

import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';
import { Deliverable } from '../models/Deliverable';
import { Task } from '../models/Task';
import { User } from '../models/User';
import { emailService } from './email/EmailService';
import { logger } from '../config/logger';

export interface RefreshStatus {
  lastRefreshDate: string | null;
  isDue: boolean;
  daysSinceRefresh: number | null;
}

export class QuarterlyRefreshService {
  private projectRepo = AppDataSource.getRepository(Project);
  private deliverableRepo = AppDataSource.getRepository(Deliverable);
  private userRepo = AppDataSource.getRepository(User);

  /**
   * Check the refresh status for a project.
   */
  async getRefreshStatus(projectId: string): Promise<RefreshStatus> {
    // Find latest web_research or competitor_analysis deliverable
    const latest = await this.deliverableRepo
      .createQueryBuilder('d')
      .innerJoin(Task, 't', 't.id = d.taskId')
      .where('t.projectId = :projectId', { projectId })
      .andWhere('d.type IN (:...types)', { types: ['web_research', 'competitor_analysis'] })
      .orderBy('d.createdAt', 'DESC')
      .getOne();

    if (!latest) {
      return { lastRefreshDate: null, isDue: false, daysSinceRefresh: null };
    }

    const daysSinceRefresh = Math.floor(
      (Date.now() - new Date(latest.createdAt).getTime()) / (24 * 60 * 60 * 1000),
    );

    return {
      lastRefreshDate: latest.createdAt.toISOString(),
      isDue: daysSinceRefresh >= 90,
      daysSinceRefresh,
    };
  }

  /**
   * Run a quarterly refresh for a single project.
   */
  async runRefresh(projectId: string): Promise<{ changes: string[]; deliverableIds: string[] }> {
    logger.info('Starting quarterly refresh', { projectId });

    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: ['workspace', 'workspace.owner'],
    });
    if (!project) throw new Error('Project not found');

    // Load existing deliverables for comparison
    const existingDeliverables = await this.deliverableRepo
      .createQueryBuilder('d')
      .innerJoin(Task, 't', 't.id = d.taskId')
      .where('t.projectId = :projectId', { projectId })
      .andWhere('d.type IN (:...types)', {
        types: ['web_research', 'competitor_analysis', 'research_synthesis'],
      })
      .orderBy('d.createdAt', 'DESC')
      .getMany();

    // Re-run research via existing tool system
    const changes: string[] = [];
    const newDeliverableIds: string[] = [];

    try {
      // Use ToolExecutionService to re-run web research
      const { ToolExecutionService } = await import('./ToolExecutionService');

      const researchResult = await ToolExecutionService.executeTool('web_search', {
        query: `${project.name} market size trends ${new Date().getFullYear()}`,
        _workflowContext: {
          projectId: project.id,
          projectName: project.name,
        },
      });

      // Compare with previous research
      const prevResearch = existingDeliverables.find(d => d.type === 'web_research');
      if (prevResearch && researchResult) {
        const comparison = this.compareResearchResults(prevResearch.content?.data, researchResult);
        changes.push(...comparison);
      }

      // Store as refresh metadata on project
      (project as any).lastQuarterlyRefresh = new Date();
      (project as any).refreshChanges = changes;
      await this.projectRepo.save(project);

      logger.info('Quarterly refresh completed', { projectId, changeCount: changes.length });
    } catch (error) {
      logger.error('Quarterly refresh failed for project', {
        projectId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }

    return { changes, deliverableIds: newDeliverableIds };
  }

  /**
   * Run the quarterly cron for all eligible projects.
   */
  async runQuarterlyCron(): Promise<{ refreshed: number; skipped: number }> {
    logger.info('Starting quarterly refresh cron');

    // Find projects with completed validations
    const projects = await this.projectRepo
      .createQueryBuilder('p')
      .innerJoin('p.workspace', 'w')
      .innerJoin('w.owner', 'u')
      .where('u.isActive = true')
      .andWhere('u.deletedAt IS NULL')
      .getMany();

    let refreshed = 0;
    let skipped = 0;

    for (const project of projects) {
      try {
        const status = await this.getRefreshStatus(project.id);

        if (!status.isDue) {
          skipped++;
          continue;
        }

        await this.runRefresh(project.id);

        // Send notification email
        const owner = await this.getProjectOwner(project.id);
        if (owner) {
          await this.sendRefreshNotification(owner, project);
        }

        refreshed++;
      } catch (error) {
        logger.error('Quarterly refresh failed', {
          projectId: project.id,
          error: error instanceof Error ? error.message : 'Unknown',
        });
        skipped++;
      }
    }

    logger.info('Quarterly refresh cron complete', { refreshed, skipped });
    return { refreshed, skipped };
  }

  private compareResearchResults(prev: any, current: any): string[] {
    const changes: string[] = [];

    if (!prev || !current) return ['New research data available'];

    // Simple comparison for key fields
    const prevStr = JSON.stringify(prev);
    const currStr = JSON.stringify(current);

    if (prevStr !== currStr) {
      changes.push('Market research data has been updated');
    }

    return changes;
  }

  private async getProjectOwner(projectId: string): Promise<User | null> {
    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: ['workspace', 'workspace.owner'],
    });
    return (project?.workspace as any)?.owner || null;
  }

  private async sendRefreshNotification(user: User, project: Project): Promise<void> {
    // Check if user is dormant (EC-007)
    const daysSinceLogin = user.lastLoginAt
      ? Math.floor((Date.now() - new Date(user.lastLoginAt).getTime()) / (24 * 60 * 60 * 1000))
      : 999;

    const isDormant = daysSinceLogin > 60;

    const subject = isDormant
      ? `Your market changed while you were away — ${project.name}`
      : `Quarterly Update: ${project.name} research refreshed`;

    const html = `<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#0f1013">
      <h2>${isDormant ? 'Things have changed' : 'Quarterly Research Refresh'}</h2>
      <p>Hi ${user.name.split(' ')[0]}, we've updated the market research for <strong>${project.name}</strong>.</p>
      ${isDormant ? '<p>It\'s been a while since your last visit. Here\'s what\'s new in your market:</p>' : ''}
      <p><a href="${process.env.FRONTEND_URL}/dashboard" style="display:inline-block;padding:10px 24px;background:#6172f3;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">View Updated Research</a></p>
    </div>`;

    try {
      await emailService.sendRawEmail(user.email, subject, html);
    } catch (error) {
      logger.error('Failed to send refresh notification', { userId: user.id });
    }
  }
}

export const quarterlyRefreshService = new QuarterlyRefreshService();
