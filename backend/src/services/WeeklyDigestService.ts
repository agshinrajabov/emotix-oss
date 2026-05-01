/**
 * WeeklyDigestService
 *
 * Sends a single weekly digest email per user (not per project)
 * consolidating landing page analytics and competitor alerts.
 *
 * Cron: Monday 9 AM UTC ('0 9 * * 1')
 */

import { AppDataSource } from '../config/database';
import { User } from '../models/User';
import { ProjectDeployment } from '../models/ProjectDeployment';
import { Project } from '../models/Project';
import { CompetitorAlert } from '../models/CompetitorAlert';
import { landingPageAnalyticsService } from './LandingPageAnalyticsService';
import { emailService } from './email/EmailService';
import { logger } from '../config/logger';

export class WeeklyDigestService {
  private userRepo = AppDataSource.getRepository(User);
  private deploymentRepo = AppDataSource.getRepository(ProjectDeployment);
  private alertRepo = AppDataSource.getRepository(CompetitorAlert);

  /**
   * Run the weekly digest for all eligible users.
   */
  async runWeeklyDigest(): Promise<{ sent: number; skipped: number }> {
    logger.info('Starting weekly digest run');

    // Find users with active deployments who haven't opted out
    const users = await this.userRepo
      .createQueryBuilder('u')
      .where('u.weeklyDigestOptOut = false')
      .andWhere('u.isActive = true')
      .andWhere('u.deletedAt IS NULL')
      .getMany();

    let sent = 0;
    let skipped = 0;

    for (const user of users) {
      try {
        const hasContent = await this.sendDigestForUser(user);
        if (hasContent) sent++;
        else skipped++;
      } catch (error) {
        logger.error('Failed to send digest for user', {
          userId: user.id,
          error: error instanceof Error ? error.message : 'Unknown',
        });
        skipped++;
      }
    }

    logger.info('Weekly digest complete', { sent, skipped });
    return { sent, skipped };
  }

  /**
   * Send digest for a single user. Returns true if email was sent.
   */
  private async sendDigestForUser(user: User): Promise<boolean> {
    // Get analytics digest
    const digest = await landingPageAnalyticsService.getUserDigest(user.id, '7d');

    // Get recent competitor alerts (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const recentAlerts = await this.alertRepo
      .createQueryBuilder('a')
      .innerJoin(Project, 'p', 'p.id = a.projectId')
      .innerJoin('p.workspace', 'w')
      .where('w.ownerId = :userId', { userId: user.id })
      .andWhere('a.detectedAt >= :since', { since: sevenDaysAgo })
      .orderBy('a.significance', 'ASC') // critical first
      .take(5)
      .getMany();

    // Skip if nothing to report
    if (digest.deployments.length === 0 && recentAlerts.length === 0) {
      return false;
    }

    // Check zero-traffic case (EC-001)
    const hasTraffic = digest.deployments.some(d => d.visitors > 0);

    const html = this.buildDigestHtml(user, digest, recentAlerts, hasTraffic);

    await emailService.sendRawEmail(
      user.email,
      hasTraffic
        ? `Weekly Update: ${digest.totalVisitorsAcrossAll} visitors this week`
        : 'Your Weekly Emotix Update',
      html,
    );

    return true;
  }

  private buildDigestHtml(
    user: User,
    digest: any,
    alerts: CompetitorAlert[],
    hasTraffic: boolean,
  ): string {
    let sections = '';

    // Analytics section
    if (digest.deployments.length > 0) {
      if (hasTraffic) {
        const rows = digest.deployments
          .map((d: any) => `<tr><td style="padding:8px">${d.projectName}</td><td style="padding:8px;text-align:right">${d.visitors}</td><td style="padding:8px;text-align:right">${d.signups}</td><td style="padding:8px;text-align:right">${d.conversionRate}%</td></tr>`)
          .join('');

        sections += `
          <h3 style="margin:24px 0 12px">Landing Page Performance</h3>
          <table style="width:100%;border-collapse:collapse;font-size:14px">
            <tr style="border-bottom:1px solid #e7e5e4"><th style="padding:8px;text-align:left">Project</th><th style="padding:8px;text-align:right">Visitors</th><th style="padding:8px;text-align:right">Signups</th><th style="padding:8px;text-align:right">Conv.</th></tr>
            ${rows}
          </table>`;
      } else {
        sections += `
          <h3 style="margin:24px 0 12px">Landing Page Update</h3>
          <p>Your landing pages haven't received visitors this week. Consider sharing them on social media or communities relevant to your target audience.</p>`;
      }
    }

    // Competitor alerts section
    if (alerts.length > 0) {
      const alertItems = alerts
        .map(a => `<li style="margin:8px 0"><strong>${a.competitorName}</strong>: ${a.title}</li>`)
        .join('');

      sections += `
        <h3 style="margin:24px 0 12px">Competitor Updates</h3>
        <ul style="padding-left:20px">${alertItems}</ul>`;
    }

    return `<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#0f1013">
      <h2>Your Weekly Update</h2>
      <p>Hi ${user.name.split(' ')[0]}, here's what happened this week.</p>
      ${sections}
      <p style="margin-top:24px"><a href="${process.env.FRONTEND_URL}/dashboard" style="display:inline-block;padding:10px 24px;background:#6172f3;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">View Dashboard</a></p>
    </div>`;
  }
}

export const weeklyDigestService = new WeeklyDigestService();
