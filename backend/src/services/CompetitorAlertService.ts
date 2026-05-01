/**
 * CompetitorAlertService
 *
 * Persists competitor monitoring results as CompetitorAlert records.
 * Wraps the existing CompetitorMonitoringService with alert persistence,
 * de-duplication, and status management.
 */

import { AppDataSource } from '../config/database';
import { CompetitorAlert, CompetitorAlertStatus } from '../models/CompetitorAlert';
import { User } from '../models/User';
import { Project } from '../models/Project';
import { logger } from '../config/logger';
import { competitorMonitoringService, CompetitorChange } from './CompetitorMonitoringService';

interface AlertFilters {
  status?: string;
  significance?: string;
  limit?: number;
  offset?: number;
}

export class CompetitorAlertService {
  private alertRepo = AppDataSource.getRepository(CompetitorAlert);
  private projectRepo = AppDataSource.getRepository(Project);

  /**
   * Run a monitoring cycle for a project and persist new alerts.
   * De-duplicates against recent alerts to prevent re-reporting.
   */
  async runMonitoringCycle(projectId: string): Promise<CompetitorAlert[]> {
    const report = await competitorMonitoringService.monitorCompetitors(projectId);
    const newAlerts: CompetitorAlert[] = [];

    for (const change of report.changes) {
      // De-duplicate: check if a similar alert was already created in the last 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const existing = await this.alertRepo
        .createQueryBuilder('a')
        .where('a.projectId = :projectId', { projectId })
        .andWhere('a.competitorName = :name', { name: change.competitorName })
        .andWhere('a.changeType = :type', { type: change.changeType })
        .andWhere('a.detectedAt >= :since', { since: thirtyDaysAgo })
        .getOne();

      if (existing) {
        logger.debug('Skipping duplicate competitor alert', {
          projectId,
          competitor: change.competitorName,
          changeType: change.changeType,
        });
        continue;
      }

      // EC-003: Competitor shutdown detection — flag as positive signal
      const changeTypeStr = String(change.changeType);
      const isShutdown = changeTypeStr === 'shutdown' || changeTypeStr === 'closed';
      const alertTitle = isShutdown
        ? `Market gap opened: ${change.competitorName} has shut down`
        : `${change.competitorName}: ${changeTypeStr.replace(/_/g, ' ')}`;
      const alertDescription = isShutdown
        ? `${change.description}\n\nSuggested action: Consider targeting their users.`
        : change.description;

      const alert = this.alertRepo.create({
        projectId,
        competitorName: change.competitorName,
        competitorUrl: (change as any).url || null,
        changeType: change.changeType as any,
        significance: (isShutdown ? 'critical' : change.significance) as any,
        title: alertTitle,
        description: alertDescription,
        sourceUrl: (change as any).sourceUrl || null,
        status: 'new',
        detectedAt: new Date(change.detectedAt),
        aiMetadata: {
          modelUsed: 'gemini',
          rawSource: change.suggestedAction || undefined,
        } as any,
      });

      await this.alertRepo.save(alert);
      newAlerts.push(alert);
    }

    logger.info('CompetitorAlertService: monitoring cycle complete', {
      projectId,
      totalChanges: report.changes.length,
      newAlerts: newAlerts.length,
    });

    return newAlerts;
  }

  /**
   * Get alerts for a project with optional filters.
   */
  async getAlerts(projectId: string, filters: AlertFilters = {}) {
    const qb = this.alertRepo
      .createQueryBuilder('a')
      .where('a.projectId = :projectId', { projectId })
      .orderBy('a.detectedAt', 'DESC');

    if (filters.status) {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    if (filters.significance) {
      qb.andWhere('a.significance = :significance', { significance: filters.significance });
    }

    const limit = Math.min(filters.limit || 20, 100);
    const offset = filters.offset || 0;
    qb.take(limit).skip(offset);

    const [alerts, total] = await qb.getManyAndCount();

    // Count unread
    const unreadCount = await this.alertRepo.count({
      where: { projectId, status: 'new' as any },
    });

    return { alerts, total, unreadCount };
  }

  /**
   * Update alert status with valid state transitions.
   * Valid transitions: new→viewed→acknowledged, any→dismissed
   */
  async updateAlertStatus(alertId: string, newStatus: CompetitorAlertStatus): Promise<CompetitorAlert> {
    const alert = await this.alertRepo.findOne({ where: { id: alertId } });
    if (!alert) {
      throw new Error('Alert not found');
    }

    const validTransitions: Record<string, string[]> = {
      new: ['viewed', 'dismissed'],
      viewed: ['acknowledged', 'dismissed'],
      acknowledged: ['dismissed'],
      dismissed: [],
    };

    if (!validTransitions[alert.status]?.includes(newStatus)) {
      throw new Error(`Invalid status transition: ${alert.status} → ${newStatus}`);
    }

    alert.status = newStatus;

    if (newStatus === 'viewed') alert.viewedAt = new Date();
    if (newStatus === 'acknowledged') alert.acknowledgedAt = new Date();

    await this.alertRepo.save(alert);
    return alert;
  }

  /**
   * Get the project that owns a specific alert (for ownership verification).
   */
  async getAlertProjectId(alertId: string): Promise<string | null> {
    const alert = await this.alertRepo.findOne({
      where: { id: alertId },
      select: ['projectId'],
    });
    return alert?.projectId || null;
  }
}

export const competitorAlertService = new CompetitorAlertService();
