/**
 * MarketWatchService
 *
 * Manages continuous market monitoring for validated startup ideas.
 * Enables, pauses, resumes, and disables MarketWatch entries linked
 * to BackgroundAgent cron jobs.  Detects changes between successive
 * ValidationReports and creates MarketAlert entities.
 *
 * Branch: 052-market-validation-engine  (Phase 6 / User Story 4)
 */

import { AppDataSource } from '../config/database';
import { MarketWatch, MarketWatchFrequency, MarketWatchAlertPreferences } from '../models/MarketWatch';
import { MarketAlert, MarketAlertType, MarketAlertSeverity } from '../models/MarketAlert';
import { ValidationReport, ValidationScores } from '../models/ValidationReport';
import { EvidenceItem } from '../models/EvidenceItem';
import { BackgroundAgent } from '../models/BackgroundAgent';
import { BackgroundAgentService } from './BackgroundAgentService';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { emailService } from './email/EmailService';
import { logger } from '../config/logger';

// ── Helpers ──────────────────────────────────────────────────────────────────

const FREQUENCY_CRON: Record<MarketWatchFrequency, string> = {
  daily: '0 9 * * *',
  weekly: '0 9 * * 1',
  biweekly: '0 9 1,15 * *',
};

function nextRunDate(frequency: MarketWatchFrequency): Date {
  const now = new Date();
  switch (frequency) {
    case 'daily':
      return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    case 'weekly':
      return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    case 'biweekly':
      return new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  }
}

// ── Alert data shape returned by detectChanges ───────────────────────────────

export interface MarketAlertData {
  alertType: MarketAlertType;
  severity: MarketAlertSeverity;
  title: string;
  description: string;
  previousValue: Record<string, any> | null;
  currentValue: Record<string, any> | null;
  evidenceIds: string[] | null;
}

// ── Service ──────────────────────────────────────────────────────────────────

export class MarketWatchService {
  /**
   * Enable continuous market monitoring for a project.
   * Creates a MarketWatch entity backed by a BackgroundAgent.
   */
  static async enable(
    projectId: string,
    userId: string,
    workspaceId: string,
    options: {
      frequency: MarketWatchFrequency;
      alertPreferences?: MarketWatchAlertPreferences;
      ideaDescription: string;
    },
  ): Promise<MarketWatch> {
    const watchRepo = AppDataSource.getRepository(MarketWatch);

    // Prevent duplicates — one active watch per project
    const existing = await watchRepo.findOne({
      where: { projectId, status: 'active' as any },
    });
    if (existing) {
      logger.info('Market watch already active for project', { projectId, watchId: existing.id });
      return existing;
    }

    const schedule = FREQUENCY_CRON[options.frequency];

    // Create a BackgroundAgent of type 'market_researcher' (closest available enum value)
    const agent = await BackgroundAgentService.createAgent(workspaceId, 'market_researcher', {
      scope: { projectIds: [projectId] },
      frequency: { maxJobsPerDay: 1, minHoursBetweenJobs: 12 },
      permissions: {
        canCreateTasks: false,
        canSendNotifications: true,
        requiresApproval: false,
      },
      costLimits: { maxTokensPerJob: 15000, maxCostPerDay: 100 },
      notifications: {
        email: options.alertPreferences?.email ?? true,
        inApp: options.alertPreferences?.inApp ?? true,
      },
    });

    // Override the default schedule with the user-chosen frequency
    const agentRepo = AppDataSource.getRepository(BackgroundAgent);
    agent.schedule = schedule;
    agent.name = 'Market Watch Monitor';
    agent.description = `Continuous market validation monitor for project ${projectId}`;
    await agentRepo.save(agent);

    // Create MarketWatch entity
    const watch = watchRepo.create({
      projectId,
      userId,
      workspaceId,
      backgroundAgentId: agent.id,
      ideaDescription: options.ideaDescription,
      schedule,
      frequency: options.frequency,
      status: 'active',
      nextRunAt: nextRunDate(options.frequency),
      alertPreferences: options.alertPreferences || {
        email: true,
        inApp: true,
        alertOn: {
          newCompetitor: true,
          discussionSpike: true,
          pricingChange: true,
          fundingAnnouncement: true,
          scoreChange: true,
        },
        minimumSeverity: 'medium',
      },
    });

    const saved = await watchRepo.save(watch);

    logger.info('Market watch enabled', {
      watchId: saved.id,
      projectId,
      frequency: options.frequency,
      agentId: agent.id,
    });

    return saved;
  }

  /**
   * Pause an active Market Watch (and its background agent).
   */
  static async pause(watchId: string): Promise<MarketWatch> {
    const watchRepo = AppDataSource.getRepository(MarketWatch);
    const watch = await watchRepo.findOne({ where: { id: watchId } });

    if (!watch) throw new Error('Market watch not found');
    if (watch.status === 'paused') return watch;

    watch.status = 'paused';
    await watchRepo.save(watch);

    if (watch.backgroundAgentId) {
      await BackgroundAgentService.pauseAgent(watch.backgroundAgentId);
    }

    logger.info('Market watch paused', { watchId });
    return watch;
  }

  /**
   * Resume a paused Market Watch.
   */
  static async resume(watchId: string): Promise<MarketWatch> {
    const watchRepo = AppDataSource.getRepository(MarketWatch);
    const watch = await watchRepo.findOne({ where: { id: watchId } });

    if (!watch) throw new Error('Market watch not found');
    if (watch.status === 'active') return watch;

    watch.status = 'active';
    watch.nextRunAt = nextRunDate(watch.frequency as MarketWatchFrequency);
    await watchRepo.save(watch);

    if (watch.backgroundAgentId) {
      await BackgroundAgentService.resumeAgent(watch.backgroundAgentId);
    }

    logger.info('Market watch resumed', { watchId });
    return watch;
  }

  /**
   * Permanently disable and remove a Market Watch.
   */
  static async disable(watchId: string): Promise<void> {
    const watchRepo = AppDataSource.getRepository(MarketWatch);
    const watch = await watchRepo.findOne({ where: { id: watchId } });

    if (!watch) throw new Error('Market watch not found');

    if (watch.backgroundAgentId) {
      await BackgroundAgentService.deleteAgent(watch.backgroundAgentId);
    }

    await watchRepo.remove(watch);
    logger.info('Market watch disabled and removed', { watchId });
  }

  /**
   * Get the active Market Watch for a project, or null.
   */
  static async getStatus(projectId: string): Promise<MarketWatch | null> {
    const watchRepo = AppDataSource.getRepository(MarketWatch);
    return watchRepo.findOne({
      where: { projectId, status: 'active' as any },
    });
  }

  /**
   * Get alerts for a Market Watch with optional filters and pagination.
   */
  static async getAlerts(
    watchId: string,
    filters: {
      status?: string;
      severity?: string;
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<{ alerts: MarketAlert[]; total: number; unreadCount: number }> {
    const alertRepo = AppDataSource.getRepository(MarketAlert);
    const limit = filters.limit || 20;
    const offset = filters.offset || 0;

    const qb = alertRepo
      .createQueryBuilder('alert')
      .where('alert.marketWatchId = :watchId', { watchId })
      .orderBy('alert.createdAt', 'DESC')
      .skip(offset)
      .take(limit);

    if (filters.status) qb.andWhere('alert.status = :status', { status: filters.status });
    if (filters.severity) qb.andWhere('alert.severity = :severity', { severity: filters.severity });

    const [alerts, total] = await qb.getManyAndCount();

    const unreadCount = await alertRepo.count({
      where: { marketWatchId: watchId, status: 'unread' as any },
    });

    return { alerts, total, unreadCount };
  }

  // ── Change Detection ─────────────────────────────────────────────────────

  /**
   * Compare two successive ValidationReports and detect notable changes.
   * Returns an array of alert data objects ready to be persisted.
   */
  static detectChanges(
    previousReport: ValidationReport,
    newReport: ValidationReport,
  ): MarketAlertData[] {
    const alerts: MarketAlertData[] = [];

    // 1. Overall score change
    if (previousReport.overallScore != null && newReport.overallScore != null) {
      const delta = newReport.overallScore - previousReport.overallScore;

      if (Math.abs(delta) >= 1.0) {
        const dropped = delta < 0;
        const severity: MarketAlertSeverity =
          delta <= -2 ? 'critical' : delta <= -1 ? 'high' : delta >= 2 ? 'high' : 'medium';

        alerts.push({
          alertType: 'score_change',
          severity,
          title: dropped
            ? `Validation score dropped by ${Math.abs(delta).toFixed(1)}`
            : `Validation score improved by ${delta.toFixed(1)}`,
          description: `Overall score moved from ${previousReport.overallScore} to ${newReport.overallScore} (${previousReport.overallLabel} -> ${newReport.overallLabel}).`,
          previousValue: { score: previousReport.overallScore, label: previousReport.overallLabel },
          currentValue: { score: newReport.overallScore, label: newReport.overallLabel },
          evidenceIds: null,
        });
      }
    }

    // 2. Dimension-level score changes
    if (previousReport.scores && newReport.scores) {
      const dimensions: Array<{ key: keyof ValidationScores; label: string }> = [
        { key: 'demandStrength', label: 'Demand Strength' },
        { key: 'competitionDensity', label: 'Competition Density' },
        { key: 'willingnessToPay', label: 'Willingness to Pay' },
        { key: 'marketTiming', label: 'Market Timing' },
        { key: 'accessibility', label: 'Accessibility' },
      ];

      for (const dim of dimensions) {
        const prev = previousReport.scores[dim.key]?.score;
        const curr = newReport.scores[dim.key]?.score;
        if (prev != null && curr != null) {
          const delta = curr - prev;
          if (Math.abs(delta) >= 1.5) {
            alerts.push({
              alertType: 'score_change',
              severity: delta <= -2 ? 'high' : 'medium',
              title: `${dim.label} ${delta < 0 ? 'decreased' : 'increased'} by ${Math.abs(delta).toFixed(1)}`,
              description: `${dim.label} moved from ${prev} to ${curr}.`,
              previousValue: { dimension: dim.key, score: prev },
              currentValue: { dimension: dim.key, score: curr },
              evidenceIds: null,
            });
          }
        }
      }
    }

    return alerts;
  }

  /**
   * Detect new competitor URLs between two report evidence sets.
   */
  static detectNewCompetitors(
    previousEvidence: EvidenceItem[],
    newEvidence: EvidenceItem[],
  ): MarketAlertData[] {
    const alerts: MarketAlertData[] = [];

    const prevCompetitorUrls = new Set(
      previousEvidence.filter((e) => e.evidenceType === 'competitor').map((e) => e.sourceUrl),
    );

    const newCompetitors = newEvidence.filter(
      (e) => e.evidenceType === 'competitor' && !prevCompetitorUrls.has(e.sourceUrl),
    );

    for (const comp of newCompetitors) {
      alerts.push({
        alertType: 'new_competitor',
        severity: 'high',
        title: `New competitor detected: ${comp.sourceTitle.substring(0, 80)}`,
        description: `A new competitor was found at ${comp.sourceUrl}. Snippet: ${comp.snippet.substring(0, 200)}`,
        previousValue: null,
        currentValue: { url: comp.sourceUrl, title: comp.sourceTitle },
        evidenceIds: [comp.id],
      });
    }

    return alerts;
  }

  /**
   * Detect discussion volume spikes (>50% increase in evidence count per category).
   */
  static detectDiscussionSpikes(
    previousEvidence: EvidenceItem[],
    newEvidence: EvidenceItem[],
  ): MarketAlertData[] {
    const alerts: MarketAlertData[] = [];

    const countByCategory = (items: EvidenceItem[]) => {
      const map = new Map<string, number>();
      for (const item of items) {
        map.set(item.sourceCategory, (map.get(item.sourceCategory) || 0) + 1);
      }
      return map;
    };

    const prevCounts = countByCategory(previousEvidence);
    const newCounts = countByCategory(newEvidence);

    for (const [category, newCount] of newCounts.entries()) {
      const prevCount = prevCounts.get(category) || 0;
      if (prevCount > 0 && newCount > prevCount * 1.5) {
        alerts.push({
          alertType: 'discussion_spike',
          severity: 'medium',
          title: `Discussion spike on ${category}`,
          description: `Evidence count for ${category} increased from ${prevCount} to ${newCount} (${Math.round(((newCount - prevCount) / prevCount) * 100)}% increase).`,
          previousValue: { category, count: prevCount },
          currentValue: { category, count: newCount },
          evidenceIds: null,
        });
      }
    }

    return alerts;
  }

  /**
   * Detect funding-related evidence in the new report.
   */
  static detectFundingSignals(newEvidence: EvidenceItem[]): MarketAlertData[] {
    const alerts: MarketAlertData[] = [];

    const fundingEvidence = newEvidence.filter((e) => e.evidenceType === 'funding');
    if (fundingEvidence.length > 0) {
      alerts.push({
        alertType: 'funding',
        severity: 'high',
        title: `${fundingEvidence.length} funding signal${fundingEvidence.length > 1 ? 's' : ''} detected`,
        description: fundingEvidence
          .slice(0, 3)
          .map((e) => `${e.sourceTitle}: ${e.snippet.substring(0, 120)}`)
          .join(' | '),
        previousValue: null,
        currentValue: { count: fundingEvidence.length },
        evidenceIds: fundingEvidence.map((e) => e.id),
      });
    }

    return alerts;
  }

  // ── Full comparison orchestration ────────────────────────────────────────

  /**
   * Run full change detection between two reports and persist alerts.
   * Called by the BackgroundAgentService after a market_researcher execution.
   */
  static async runChangeDetectionAndAlert(
    watchId: string,
    previousReportId: string,
    newReportId: string,
  ): Promise<MarketAlert[]> {
    const reportRepo = AppDataSource.getRepository(ValidationReport);
    const evidenceRepo = AppDataSource.getRepository(EvidenceItem);
    const alertRepo = AppDataSource.getRepository(MarketAlert);
    const watchRepo = AppDataSource.getRepository(MarketWatch);

    const [previousReport, newReport] = await Promise.all([
      reportRepo.findOne({ where: { id: previousReportId } }),
      reportRepo.findOne({ where: { id: newReportId } }),
    ]);

    if (!previousReport || !newReport) {
      logger.warn('Cannot run change detection — report(s) not found', {
        previousReportId,
        newReportId,
      });
      return [];
    }

    const [previousEvidence, newEvidence] = await Promise.all([
      evidenceRepo.find({ where: { reportId: previousReportId } }),
      evidenceRepo.find({ where: { reportId: newReportId } }),
    ]);

    // Collect all alert data
    const allAlertData: MarketAlertData[] = [
      ...this.detectChanges(previousReport, newReport),
      ...this.detectNewCompetitors(previousEvidence, newEvidence),
      ...this.detectDiscussionSpikes(previousEvidence, newEvidence),
      ...this.detectFundingSignals(newEvidence),
    ];

    if (allAlertData.length === 0) {
      logger.info('No market alerts detected', { watchId, newReportId });
      return [];
    }

    // Load watch for alert preferences filtering + user/project for email
    const watch = await watchRepo.findOne({
      where: { id: watchId },
      relations: ['user', 'project'],
    });
    const prefs = watch?.alertPreferences;

    // Filter by alert preferences
    const filteredAlerts = allAlertData.filter((a) => {
      if (!prefs) return true;

      // Filter by minimum severity
      const severityOrder: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 3 };
      if (severityOrder[a.severity] < severityOrder[prefs.minimumSeverity]) return false;

      // Filter by alert type preferences
      const typeMap: Record<string, keyof typeof prefs.alertOn> = {
        new_competitor: 'newCompetitor',
        discussion_spike: 'discussionSpike',
        pricing_change: 'pricingChange',
        funding: 'fundingAnnouncement',
        score_change: 'scoreChange',
      };
      const prefKey = typeMap[a.alertType];
      if (prefKey && !prefs.alertOn[prefKey]) return false;

      return true;
    });

    // Persist alerts
    const savedAlerts: MarketAlert[] = [];
    for (const data of filteredAlerts) {
      const alert = alertRepo.create({
        marketWatchId: watchId,
        reportId: newReportId,
        alertType: data.alertType,
        severity: data.severity,
        title: data.title,
        description: data.description,
        previousValue: data.previousValue,
        currentValue: data.currentValue,
        evidenceIds: data.evidenceIds,
        status: 'unread',
      });
      const saved = await alertRepo.save(alert);
      savedAlerts.push(saved);
    }

    // Update watch stats
    if (watch) {
      watch.lastRunAt = new Date();
      watch.nextRunAt = nextRunDate(watch.frequency as MarketWatchFrequency);
      watch.totalRuns = (watch.totalRuns || 0) + 1;
      await watchRepo.save(watch);
    }

    // Emit WebSocket events for real-time alerts
    if (watch?.workspaceId) {
      emitToWorkspace(watch.workspaceId, 'market_watch:alerts', {
        watchId,
        projectId: watch.projectId,
        alertCount: savedAlerts.length,
        alerts: savedAlerts.map((a) => ({
          id: a.id,
          alertType: a.alertType,
          severity: a.severity,
          title: a.title,
        })),
      });
    }

    // Send email alerts if email preference is enabled
    const shouldEmail = prefs?.email !== false && watch?.user?.email;
    if (shouldEmail) {
      const projectName = watch!.project?.name || watch!.ideaDescription?.substring(0, 50) || 'Your project';
      for (const alert of savedAlerts) {
        try {
          await emailService.sendMarketAlertEmail({
            userEmail: watch!.user.email,
            alertType: alert.alertType,
            severity: alert.severity,
            title: alert.title,
            description: alert.description,
            projectName,
            reportId: newReportId,
            overallScore: newReport.overallScore,
            overallLabel: newReport.overallLabel,
          });
        } catch (err) {
          // Non-blocking — log and continue
          logger.error('Failed to send market alert email', {
            watchId,
            alertId: alert.id,
            error: err instanceof Error ? err.message : 'Unknown',
          });
        }
      }
    }

    logger.info('Market alerts created', {
      watchId,
      newReportId,
      totalDetected: allAlertData.length,
      totalSaved: savedAlerts.length,
      emailsSent: shouldEmail ? savedAlerts.length : 0,
    });

    return savedAlerts;
  }
}
