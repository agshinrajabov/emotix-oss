import { Resend } from 'resend';
import { logger } from '../../config/logger';
import { EMAIL_TOKENS } from './tokens';

// Template imports
import { verificationTemplate } from './templates/verification';
import { welcomeTemplate } from './templates/welcome';
import { magicLinkTemplate } from './templates/magicLink';
import { passwordResetTemplate } from './templates/passwordReset';
import { oauthResetTemplate } from './templates/oauthReset';
import { passwordChangedTemplate } from './templates/passwordChanged';
import { accountLockedTemplate } from './templates/accountLocked';
import { reengagementTemplate } from './templates/reengagement';
import { pulseDigestTemplate } from './templates/pulseDigest';
import { backgroundAgentTemplate } from './templates/backgroundAgent';
import { invitationTemplate } from './templates/invitation';
import { verificationCodeTemplate } from './templates/verificationCode';
import { startupConfirmationTemplate } from './templates/startupConfirmation';
import { startupApprovedTemplate } from './templates/startupApproved';
import { startupRejectedTemplate } from './templates/startupRejected';
import { marketAlertTemplate } from './templates/marketAlert';

export class EmailService {
  private resend: Resend;
  private fromEmail = EMAIL_TOKENS.fromEmail;

  constructor() {
    this.resend = new Resend(process.env.RESEND_API_KEY);
  }

  private async send(to: string, subject: string, html: string): Promise<void> {
    await this.resend.emails.send({ from: this.fromEmail, to, subject, html });
  }

  async sendVerificationEmail(email: string, token: string): Promise<void> {
    const url = `${process.env.FRONTEND_URL}/verify?token=${token}`;
    try {
      await this.send(email, 'Verify your Emotix account', verificationTemplate(url));
      logger.info('Verification email sent', { email });
    } catch (error) {
      logger.error('Failed to send verification email', { email, error: error instanceof Error ? error.message : 'Unknown' });
      throw new Error('Failed to send verification email');
    }
  }

  async sendWelcomeEmail(email: string, name: string): Promise<void> {
    try {
      await this.send(email, 'Welcome to Emotix', welcomeTemplate(name));
      logger.info('Welcome email sent', { email });
    } catch (error) {
      logger.error('Failed to send welcome email', { email });
    }
  }

  async sendPasswordResetEmail(email: string, token: string | null, isOAuthAccount: boolean = false): Promise<void> {
    const resetUrl = token ? `${process.env.FRONTEND_URL}/reset-password?token=${token}` : null;
    try {
      const subject = isOAuthAccount ? 'Password Reset - OAuth Account' : 'Reset your Emotix password';
      const html = isOAuthAccount ? oauthResetTemplate() : passwordResetTemplate(resetUrl!);
      await this.send(email, subject, html);
      logger.info('Password reset email sent', { email });
    } catch (error) {
      logger.error('Failed to send password reset email', { email });
      throw new Error('Failed to send password reset email');
    }
  }

  async sendPasswordChangedEmail(email: string, name: string): Promise<void> {
    try {
      await this.send(email, 'Your Emotix password was changed', passwordChangedTemplate(name));
      logger.info('Password changed email sent', { email });
    } catch (error) {
      logger.error('Failed to send password changed email', { email });
    }
  }

  async sendAccountLockedEmail(email: string, name: string, minutes: number): Promise<void> {
    try {
      await this.send(email, 'Your Emotix account has been temporarily locked', accountLockedTemplate(name, minutes));
      logger.info('Account locked email sent', { email });
    } catch (error) {
      logger.error('Failed to send account locked email', { email });
    }
  }

  async sendMagicLinkEmail(email: string, token: string): Promise<void> {
    const backendUrl = process.env.BACKEND_URL || 'https://api.emotix.co';
    const magicUrl = `${backendUrl}/api/auth/magic-login/${token}`;
    try {
      await this.send(email, 'Sign in to Emotix', magicLinkTemplate(magicUrl));
      logger.info('Magic link sent', { email });
    } catch (error) {
      logger.error('Failed to send magic link', { email });
      throw new Error('Failed to send magic link');
    }
  }

  async sendBackgroundAgentReport(data: {
    userEmail: string;
    agentName: string;
    agentType: string;
    summary: string;
    insights: string[];
    tasksCreated: number;
    workspaceName?: string;
  }): Promise<void> {
    try {
      await this.send(
        data.userEmail,
        `${data.agentName} - New Insights Available`,
        backgroundAgentTemplate(data),
      );
      logger.info('Background agent report sent', { email: data.userEmail });
    } catch (error) {
      logger.error('Failed to send background agent report', { email: data.userEmail });
      throw new Error('Failed to send report');
    }
  }

  async sendReengagementEmail(data: {
    userEmail: string;
    userName: string;
    daysSinceLastLogin: number;
    projects: Array<{ name: string; lastActivity: string; pendingTasks: number }>;
    creditsRemaining: number;
  }): Promise<void> {
    try {
      await this.send(
        data.userEmail,
        `We miss you, ${data.userName}! Your projects are waiting`,
        reengagementTemplate(data),
      );
      logger.info('Re-engagement email sent', { email: data.userEmail, daysSinceLastLogin: data.daysSinceLastLogin });
    } catch (error) {
      logger.error('Failed to send re-engagement email', { email: data.userEmail, error: error instanceof Error ? error.message : 'Unknown' });
    }
  }

  async sendPulseDigest(data: {
    userEmail: string;
    userName: string;
    projectName: string;
    projectId: string;
    weekNumber: number;
    healthScore: number;
    healthTrend: 'improving' | 'stable' | 'declining';
    insights: Array<{ type: 'positive' | 'warning' | 'opportunity' | 'neutral'; title: string; description: string }>;
    suggestedTasks: Array<{ id: string; title: string; description: string; estimatedCredits: number; priority: 'high' | 'medium' | 'low' }>;
  }): Promise<void> {
    try {
      await this.send(
        data.userEmail,
        `${data.projectName} - Weekly Pulse (Week ${data.weekNumber})`,
        pulseDigestTemplate(data),
      );
      logger.info('Pulse digest sent', { email: data.userEmail, projectId: data.projectId, weekNumber: data.weekNumber });
    } catch (error) {
      logger.error('Failed to send pulse digest', { email: data.userEmail, projectId: data.projectId, error: error instanceof Error ? error.message : 'Unknown' });
      throw new Error('Failed to send pulse digest');
    }
  }
  async sendInvitationEmail(params: {
    email: string;
    acceptUrl: string;
    companyName?: string | null;
    personalNote?: string | null;
    credits: number;
    expiresInDays: number;
  }): Promise<void> {
    try {
      await this.send(
        params.email,
        "You're invited to Emotix!",
        invitationTemplate(params),
      );
      logger.info('Invitation email sent', { email: params.email });
    } catch (error) {
      logger.error('Failed to send invitation email', { email: params.email, error: error instanceof Error ? error.message : 'Unknown' });
      throw new Error('Failed to send invitation email');
    }
  }

  async sendVerificationCodeEmail(email: string, code: string, userName: string): Promise<void> {
    try {
      await this.send(
        email,
        `${code} is your Emotix verification code`,
        verificationCodeTemplate(code, userName),
      );
      logger.info('Verification code email sent', { email });
    } catch (error) {
      logger.error('Failed to send verification code email', { email, error: error instanceof Error ? error.message : 'Unknown' });
      throw new Error('Failed to send verification code email');
    }
  }
  /**
   * Send a raw email with pre-built HTML (used by EmailSequenceService).
   */
  async sendRawEmail(to: string, subject: string, html: string): Promise<void> {
    try {
      await this.send(to, subject, html);
      logger.info('Raw email sent', { to, subject: subject.slice(0, 50) });
    } catch (error) {
      logger.error('Failed to send raw email', { to, error: error instanceof Error ? error.message : 'Unknown' });
      throw error;
    }
  }

  /**
   * Send a submission confirmation to a startup program applicant.
   * Non-blocking — errors are logged but not re-thrown.
   */
  async sendStartupConfirmationEmail(email: string, founderName: string, startupName: string): Promise<void> {
    try {
      const html = startupConfirmationTemplate(founderName, startupName);
      await this.send(email, 'We received your application — Emotix for Startups', html);
      logger.info('Startup confirmation email sent', { email });
    } catch (error) {
      logger.error('Failed to send startup confirmation email', { email, error: error instanceof Error ? error.message : 'Unknown' });
    }
  }

  /**
   * Send an approval email to an accepted startup program applicant.
   * Non-blocking — errors are logged but not re-thrown.
   */
  async sendStartupApprovedEmail(data: { email: string; founderName: string; startupName: string; magicLink: string }): Promise<void> {
    try {
      const html = startupApprovedTemplate(data);
      await this.send(data.email, "You're in — Emotix for Startups", html);
      logger.info('Startup approved email sent', { email: data.email });
    } catch (error) {
      logger.error('Failed to send startup approved email', { email: data.email, error: error instanceof Error ? error.message : 'Unknown' });
    }
  }

  /**
   * Send a polite decline email to a rejected startup program applicant.
   * Non-blocking — errors are logged but not re-thrown.
   */
  async sendStartupRejectedEmail(data: { email: string; founderName: string; startupName: string }): Promise<void> {
    try {
      const html = startupRejectedTemplate(data);
      await this.send(data.email, 'Your Emotix Startup Program application', html);
      logger.info('Startup rejected email sent', { email: data.email });
    } catch (error) {
      logger.error('Failed to send startup rejected email', { email: data.email, error: error instanceof Error ? error.message : 'Unknown' });
    }
  }
  /**
   * Send a market alert email when Market Watch detects a notable change.
   * Non-blocking -- errors are logged but not re-thrown.
   */
  async sendMarketAlertEmail(data: {
    userEmail: string;
    alertType: string;
    severity: string;
    title: string;
    description: string;
    projectName: string;
    reportId?: string;
    overallScore?: number;
    overallLabel?: string;
  }): Promise<void> {
    try {
      const html = marketAlertTemplate(data);
      const severityLabel = data.severity.charAt(0).toUpperCase() + data.severity.slice(1);
      await this.send(
        data.userEmail,
        `[${severityLabel}] Market Alert — ${data.projectName}`,
        html,
      );
      logger.info('Market alert email sent', { email: data.userEmail, alertType: data.alertType, severity: data.severity });
    } catch (error) {
      logger.error('Failed to send market alert email', {
        email: data.userEmail,
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }
}

export const emailService = new EmailService();
