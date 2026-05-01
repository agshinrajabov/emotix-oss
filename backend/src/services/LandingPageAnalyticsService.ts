/**
 * LandingPageAnalyticsService
 *
 * Handles ingestion, aggregation, and querying of landing page visitor analytics.
 * Separate from the workspace AnalyticsService which tracks agent/task metrics.
 */

import { AppDataSource } from '../config/database';
import { LandingPageAnalytics } from '../models/LandingPageAnalytics';
import { ProjectDeployment } from '../models/ProjectDeployment';
import { Project } from '../models/Project';
import { logger } from '../config/logger';
import crypto from 'crypto';

// ---------- Types ----------

interface AnalyticsEventPayload {
  deploymentId: string;
  type: 'pageview' | 'conversion';
  referrer?: string;
  path?: string;
  screenWidth?: number;
  utmSource?: string;
  formId?: string;
  timestamp: string;
}

interface DailyStat {
  date: string;
  visitors: number;
  uniqueVisitors: number;
  signups: number;
  conversionRate: number;
}

export interface AnalyticsSummaryResponse {
  deploymentId: string;
  period: string;
  totalVisitors: number;
  uniqueVisitors: number;
  totalSignups: number;
  conversionRate: number;
  bounceRate: number;
  avgTimeOnPageSeconds: number;
  topReferralSources: Array<{ source: string; count: number }>;
  deviceBreakdown: { desktop: number; mobile: number; tablet: number };
  dailyStats: DailyStat[];
  trend: {
    visitorsChange: number;       // percentage change vs previous period
    signupsChange: number;
    direction: 'up' | 'down' | 'flat';
  };
}

export interface UserAnalyticsDigestResponse {
  period: string;
  totalVisitorsAcrossAll: number;
  totalSignupsAcrossAll: number;
  deployments: Array<{
    deploymentId: string;
    projectName: string;
    deploymentUrl: string;
    visitors: number;
    signups: number;
    conversionRate: number;
    trend: { visitorsChange: number; direction: 'up' | 'down' | 'flat' };
  }>;
}

// ---------- Service ----------

export class LandingPageAnalyticsService {
  private analyticsRepo = AppDataSource.getRepository(LandingPageAnalytics);
  private deploymentRepo = AppDataSource.getRepository(ProjectDeployment);

  /**
   * Ingest a tracking event (pageview or conversion).
   * Upserts the daily analytics row for (deploymentId, today).
   */
  async ingestEvent(payload: AnalyticsEventPayload, ip: string, userAgent: string): Promise<void> {
    const { deploymentId, type } = payload;

    // Verify deployment exists
    const deployment = await this.deploymentRepo.findOne({ where: { id: deploymentId } });
    if (!deployment || !deployment.analyticsEnabled) {
      return; // Silently drop unknown or disabled deployments
    }

    const todayUTC = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

    // Hash IP + User-Agent for unique visitor fingerprint (privacy-safe)
    const fingerprint = crypto
      .createHash('sha256')
      .update(`${ip}:${userAgent}:${todayUTC}`)
      .digest('hex')
      .slice(0, 16);

    // Upsert daily analytics row
    let row = await this.analyticsRepo.findOne({
      where: { deploymentId, date: todayUTC },
    });

    if (!row) {
      row = this.analyticsRepo.create({
        deploymentId,
        date: todayUTC,
        visitorCount: 0,
        uniqueVisitorCount: 0,
        signupCount: 0,
        bounceRate: 0,
        avgTimeOnPageSeconds: 0,
        referralSources: {},
        deviceBreakdown: { desktop: 0, mobile: 0, tablet: 0 },
        topCountries: null,
      });
    }

    if (type === 'pageview') {
      row.visitorCount += 1;

      // Track unique visitors using a simple approach:
      // Store fingerprints in a day-scoped set (in referralSources._fingerprints)
      const fingerprints: string[] = (row.referralSources as any)._fingerprints || [];
      if (!fingerprints.includes(fingerprint)) {
        fingerprints.push(fingerprint);
        row.uniqueVisitorCount += 1;
      }
      (row.referralSources as any)._fingerprints = fingerprints;

      // Track referral source
      const source = this.normalizeReferrer(payload.referrer || 'direct');
      const sources = { ...row.referralSources };
      delete (sources as any)._fingerprints;
      sources[source] = (sources[source] || 0) + 1;
      // Put fingerprints back
      Object.assign(sources, { _fingerprints: fingerprints });
      row.referralSources = sources;

      // Track device type
      if (row.deviceBreakdown && payload.screenWidth) {
        const deviceType = payload.screenWidth < 768 ? 'mobile' : payload.screenWidth < 1024 ? 'tablet' : 'desktop';
        row.deviceBreakdown[deviceType] += 1;
      }
    } else if (type === 'conversion') {
      row.signupCount += 1;
    }

    await this.analyticsRepo.save(row);

    // Update denormalized counters on deployment
    if (type === 'pageview') {
      await this.deploymentRepo.increment({ id: deploymentId }, 'totalLifetimeVisitors', 1);
    } else if (type === 'conversion') {
      await this.deploymentRepo.increment({ id: deploymentId }, 'totalLifetimeSignups', 1);
    }
  }

  /**
   * Get analytics summary for a deployment over a given period.
   */
  async getSummary(deploymentId: string, period: string = '7d'): Promise<AnalyticsSummaryResponse> {
    const days = this.periodToDays(period);
    const now = new Date();
    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - days);

    const prevStartDate = new Date(startDate);
    prevStartDate.setDate(prevStartDate.getDate() - days);

    // Current period
    const currentRows = await this.analyticsRepo
      .createQueryBuilder('a')
      .where('a.deploymentId = :deploymentId', { deploymentId })
      .andWhere('a.date >= :startDate', { startDate: startDate.toISOString().split('T')[0] })
      .orderBy('a.date', 'ASC')
      .getMany();

    // Previous period for trend calculation
    const prevRows = await this.analyticsRepo
      .createQueryBuilder('a')
      .where('a.deploymentId = :deploymentId', { deploymentId })
      .andWhere('a.date >= :prevStart', { prevStart: prevStartDate.toISOString().split('T')[0] })
      .andWhere('a.date < :startDate', { startDate: startDate.toISOString().split('T')[0] })
      .getMany();

    const currentTotals = this.aggregateRows(currentRows);
    const prevTotals = this.aggregateRows(prevRows);

    const visitorsChange = prevTotals.totalVisitors > 0
      ? ((currentTotals.totalVisitors - prevTotals.totalVisitors) / prevTotals.totalVisitors) * 100
      : currentTotals.totalVisitors > 0 ? 100 : 0;

    const signupsChange = prevTotals.totalSignups > 0
      ? ((currentTotals.totalSignups - prevTotals.totalSignups) / prevTotals.totalSignups) * 100
      : currentTotals.totalSignups > 0 ? 100 : 0;

    return {
      deploymentId,
      period,
      totalVisitors: currentTotals.totalVisitors,
      uniqueVisitors: currentTotals.uniqueVisitors,
      totalSignups: currentTotals.totalSignups,
      conversionRate: currentTotals.uniqueVisitors > 0
        ? Number(((currentTotals.totalSignups / currentTotals.uniqueVisitors) * 100).toFixed(2))
        : 0,
      bounceRate: currentTotals.avgBounceRate,
      avgTimeOnPageSeconds: currentTotals.avgTimeOnPage,
      topReferralSources: currentTotals.topReferralSources,
      deviceBreakdown: currentTotals.deviceBreakdown,
      dailyStats: currentRows.map(r => ({
        date: typeof r.date === 'string' ? r.date : new Date(r.date).toISOString().split('T')[0],
        visitors: r.visitorCount,
        uniqueVisitors: r.uniqueVisitorCount,
        signups: r.signupCount,
        conversionRate: r.uniqueVisitorCount > 0
          ? Number(((r.signupCount / r.uniqueVisitorCount) * 100).toFixed(2))
          : 0,
      })),
      trend: {
        visitorsChange: Number(visitorsChange.toFixed(1)),
        signupsChange: Number(signupsChange.toFixed(1)),
        direction: visitorsChange > 2 ? 'up' : visitorsChange < -2 ? 'down' : 'flat',
      },
    };
  }

  /**
   * Get aggregated analytics digest across all deployments for a user.
   */
  async getUserDigest(userId: string, period: string = '7d'): Promise<UserAnalyticsDigestResponse> {
    const days = this.periodToDays(period);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const prevStartDate = new Date(startDate);
    prevStartDate.setDate(prevStartDate.getDate() - days);

    // Find all deployments for user's projects
    const deployments = await this.deploymentRepo
      .createQueryBuilder('d')
      .innerJoin(Project, 'p', 'p.id = d.projectId')
      .innerJoin('p.workspace', 'w')
      .where('w.ownerId = :userId', { userId })
      .andWhere('d.analyticsEnabled = true')
      .andWhere('d.status = :status', { status: 'live' })
      .select(['d.id', 'd.deploymentUrl', 'd.projectId'])
      .addSelect('p.name', 'projectName')
      .getRawMany();

    let totalVisitorsAcrossAll = 0;
    let totalSignupsAcrossAll = 0;
    const deploymentDigests = [];

    for (const dep of deployments) {
      const currentRows = await this.analyticsRepo
        .createQueryBuilder('a')
        .where('a.deploymentId = :deploymentId', { deploymentId: dep.d_id })
        .andWhere('a.date >= :startDate', { startDate: startDate.toISOString().split('T')[0] })
        .getMany();

      const prevRows = await this.analyticsRepo
        .createQueryBuilder('a')
        .where('a.deploymentId = :deploymentId', { deploymentId: dep.d_id })
        .andWhere('a.date >= :prevStart', { prevStart: prevStartDate.toISOString().split('T')[0] })
        .andWhere('a.date < :startDate', { startDate: startDate.toISOString().split('T')[0] })
        .getMany();

      const current = this.aggregateRows(currentRows);
      const prev = this.aggregateRows(prevRows);

      const visitorsChange = prev.totalVisitors > 0
        ? ((current.totalVisitors - prev.totalVisitors) / prev.totalVisitors) * 100
        : current.totalVisitors > 0 ? 100 : 0;

      totalVisitorsAcrossAll += current.totalVisitors;
      totalSignupsAcrossAll += current.totalSignups;

      deploymentDigests.push({
        deploymentId: dep.d_id,
        projectName: dep.projectName,
        deploymentUrl: dep.d_deploymentUrl,
        visitors: current.totalVisitors,
        signups: current.totalSignups,
        conversionRate: current.uniqueVisitors > 0
          ? Number(((current.totalSignups / current.uniqueVisitors) * 100).toFixed(2))
          : 0,
        trend: {
          visitorsChange: Number(visitorsChange.toFixed(1)),
          direction: (visitorsChange > 2 ? 'up' : visitorsChange < -2 ? 'down' : 'flat') as 'up' | 'down' | 'flat',
        },
      });
    }

    return {
      period,
      totalVisitorsAcrossAll,
      totalSignupsAcrossAll,
      deployments: deploymentDigests,
    };
  }

  // ---------- Helpers ----------

  private normalizeReferrer(referrer: string): string {
    if (!referrer || referrer === 'direct') return 'direct';
    try {
      const url = new URL(referrer);
      return url.hostname.replace('www.', '');
    } catch {
      return referrer.slice(0, 100);
    }
  }

  private periodToDays(period: string): number {
    switch (period) {
      case '7d': return 7;
      case '30d': return 30;
      case '90d': return 90;
      case 'all': return 365;
      default: return 7;
    }
  }

  private aggregateRows(rows: LandingPageAnalytics[]) {
    let totalVisitors = 0;
    let uniqueVisitors = 0;
    let totalSignups = 0;
    let totalBounceRate = 0;
    let totalTimeOnPage = 0;
    const allSources: Record<string, number> = {};
    const deviceTotals = { desktop: 0, mobile: 0, tablet: 0 };

    for (const row of rows) {
      totalVisitors += row.visitorCount;
      uniqueVisitors += row.uniqueVisitorCount;
      totalSignups += row.signupCount;
      totalBounceRate += Number(row.bounceRate);
      totalTimeOnPage += row.avgTimeOnPageSeconds;

      // Aggregate referral sources (skip _fingerprints)
      if (row.referralSources) {
        for (const [key, value] of Object.entries(row.referralSources)) {
          if (key === '_fingerprints') continue;
          allSources[key] = (allSources[key] || 0) + (value as number);
        }
      }

      // Aggregate device breakdown
      if (row.deviceBreakdown) {
        deviceTotals.desktop += row.deviceBreakdown.desktop || 0;
        deviceTotals.mobile += row.deviceBreakdown.mobile || 0;
        deviceTotals.tablet += row.deviceBreakdown.tablet || 0;
      }
    }

    const topReferralSources = Object.entries(allSources)
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      totalVisitors,
      uniqueVisitors,
      totalSignups,
      avgBounceRate: rows.length > 0 ? Number((totalBounceRate / rows.length).toFixed(4)) : 0,
      avgTimeOnPage: rows.length > 0 ? Math.round(totalTimeOnPage / rows.length) : 0,
      topReferralSources,
      deviceBreakdown: deviceTotals,
    };
  }
}

export const landingPageAnalyticsService = new LandingPageAnalyticsService();
