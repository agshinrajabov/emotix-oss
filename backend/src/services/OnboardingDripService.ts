/**
 * OnboardingDripService
 *
 * Sends 5 onboarding emails to new users based on their signup date:
 *   Day 0  — "Your AI research team is ready" (immediate welcome)
 *   Day 2  — "$233B and growing at 19.1%" (value demo)
 *   Day 5  — "ChatGPT vs Emotix" (differentiation)
 *   Day 10 — "4 days left" (urgency)
 *   Day 13 — "Tomorrow your trial ends" (final conversion)
 *
 * Tracking: Uses onboardingState.dripEmailsSent (array of day numbers)
 * in the User JSONB column — no migration needed.
 *
 * Rate limiting: Processes max 80 emails per cron run to stay within
 * Resend free tier (100/day), leaving buffer for transactional emails.
 */

import { AppDataSource } from '../config/database';
import { User } from '../models/User';
import { emailService } from './email/EmailService';
import { logger } from '../config/logger';
import {
  onboardingDay0Template,
  onboardingDay2Template,
  onboardingDay5Template,
  onboardingDay10Template,
  onboardingDay13Template,
} from './email/templates/onboardingDrip';

interface DripEmail {
  day: number;
  subject: string;
  templateFn: (firstName: string) => string;
}

const DRIP_SCHEDULE: DripEmail[] = [
  { day: 0,  subject: 'Your AI research team is ready',       templateFn: onboardingDay0Template },
  { day: 2,  subject: '$233B and growing at 19.1%',           templateFn: onboardingDay2Template },
  { day: 5,  subject: 'ChatGPT vs Emotix (real comparison)',  templateFn: onboardingDay5Template },
  { day: 10, subject: '4 days left — your research is saved', templateFn: onboardingDay10Template },
  { day: 13, subject: 'Tomorrow your trial ends',             templateFn: onboardingDay13Template },
];

const MAX_EMAILS_PER_RUN = 80;

export class OnboardingDripService {
  private userRepo = AppDataSource.getRepository(User);

  /**
   * Main cron handler — find users who need a drip email and send it.
   */
  async processOnboardingDrips(): Promise<{ sent: number; errors: number }> {
    let sent = 0;
    let errors = 0;

    try {
      // Get all verified, active users who haven't opted out of email sequences
      // and were created within the last 15 days (trial window + 1 day buffer)
      const fifteenDaysAgo = new Date();
      fifteenDaysAgo.setDate(fifteenDaysAgo.getDate() - 15);

      const users = await this.userRepo
        .createQueryBuilder('user')
        .where('user.emailVerified = :verified', { verified: true })
        .andWhere('user.isActive = :active', { active: true })
        .andWhere('user.emailSequenceOptOut = :optOut', { optOut: false })
        .andWhere('user.createdAt >= :since', { since: fifteenDaysAgo })
        .andWhere('user.deletedAt IS NULL')
        .getMany();

      logger.info('Onboarding drip: checking users', { eligible: users.length });

      for (const user of users) {
        if (sent >= MAX_EMAILS_PER_RUN) {
          logger.info('Onboarding drip: daily limit reached', { sent });
          break;
        }

        const daysSinceSignup = this.daysSince(user.createdAt);
        const sentDays = this.getSentDays(user);

        // Find the next email to send
        for (const drip of DRIP_SCHEDULE) {
          if (daysSinceSignup >= drip.day && !sentDays.includes(drip.day)) {
            try {
              const firstName = (user.name || '').split(' ')[0] || 'there';
              const html = drip.templateFn(firstName);

              await emailService.sendRawEmail(user.email, drip.subject, html);

              // Track that we sent this drip
              await this.markDripSent(user, drip.day);

              sent++;
              logger.info('Onboarding drip sent', {
                email: user.email,
                day: drip.day,
                subject: drip.subject,
              });

              // Only send one email per user per run
              break;
            } catch (err) {
              errors++;
              logger.error('Onboarding drip failed', {
                email: user.email,
                day: drip.day,
                error: err instanceof Error ? err.message : 'Unknown',
              });

              // If rate limited, stop entirely
              const msg = err instanceof Error ? err.message : '';
              if (msg.includes('rate') || msg.includes('limit') || msg.includes('quota')) {
                logger.warn('Onboarding drip: rate limit hit, stopping');
                return { sent, errors };
              }
            }
          }
        }
      }
    } catch (err) {
      logger.error('Onboarding drip service error', {
        error: err instanceof Error ? err.message : 'Unknown',
      });
    }

    logger.info('Onboarding drip run complete', { sent, errors });
    return { sent, errors };
  }

  /**
   * Send the Day 0 email immediately (called from auth route on verification).
   */
  async sendImmediateWelcomeDrip(user: User): Promise<void> {
    try {
      if (user.emailSequenceOptOut) return;

      const sentDays = this.getSentDays(user);
      if (sentDays.includes(0)) return;

      const firstName = (user.name || '').split(' ')[0] || 'there';
      const html = onboardingDay0Template(firstName);
      await emailService.sendRawEmail(user.email, 'Your AI research team is ready', html);
      await this.markDripSent(user, 0);

      logger.info('Immediate onboarding drip sent (Day 0)', { email: user.email });
    } catch (err) {
      logger.error('Failed to send immediate onboarding drip', {
        email: user.email,
        error: err instanceof Error ? err.message : 'Unknown',
      });
    }
  }

  private daysSince(date: Date): number {
    const now = new Date();
    const diff = now.getTime() - new Date(date).getTime();
    return Math.floor(diff / (1000 * 60 * 60 * 24));
  }

  private getSentDays(user: User): number[] {
    const state = user.onboardingState as any;
    return state?.dripEmailsSent || [];
  }

  private async markDripSent(user: User, day: number): Promise<void> {
    const state = (user.onboardingState as any) || {};
    const sentDays: number[] = state.dripEmailsSent || [];
    sentDays.push(day);

    await this.userRepo
      .createQueryBuilder()
      .update(User)
      .set({
        onboardingState: {
          ...state,
          dripEmailsSent: sentDays,
        },
      })
      .where('id = :id', { id: user.id })
      .execute();
  }
}

export const onboardingDripService = new OnboardingDripService();
