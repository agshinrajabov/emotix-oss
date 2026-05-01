import { AppDataSource } from '../config/database';
import { User } from '../models/User';
import { Project } from '../models/Project';
import { UserCredits } from '../models/UserCredits';
import { emailService } from './EmailService';
import { logger } from '../config/logger';
import { LessThan, MoreThan } from 'typeorm';

/**
 * ReengagementService - Sends re-engagement emails to inactive users
 *
 * Triggers when:
 * - User hasn't logged in for 7+ days
 * - User hasn't received a re-engagement email in the last 14 days
 */
export class ReengagementService {
  private userRepo = AppDataSource.getRepository(User);
  private projectRepo = AppDataSource.getRepository(Project);
  private creditsRepo = AppDataSource.getRepository(UserCredits);

  /**
   * Find and email inactive users
   * Returns count of emails sent
   */
  async processInactiveUsers(): Promise<{ sent: number; errors: number }> {
    const stats = { sent: 0, errors: 0 };

    try {
      // Find users who haven't logged in for 7+ days
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const fourteenDaysAgo = new Date();
      fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

      const inactiveUsers = await this.userRepo.find({
        where: {
          lastLoginAt: LessThan(sevenDaysAgo),
          emailVerified: true,
          // Don't email users who were emailed in last 14 days
          lastReengagementEmail: LessThan(fourteenDaysAgo),
        },
        take: 50, // Process 50 users at a time
      });

      // Also get users who have never received re-engagement email
      const neverEmailedUsers = await this.userRepo.find({
        where: {
          lastLoginAt: LessThan(sevenDaysAgo),
          emailVerified: true,
        },
        take: 50,
      });

      const allUsers = [...inactiveUsers, ...neverEmailedUsers];
      const uniqueUsers = allUsers.filter(
        (user, index, self) => self.findIndex(u => u.id === user.id) === index
      );

      logger.info(`📧 [REENGAGEMENT] Found ${uniqueUsers.length} inactive users to email`);

      for (const user of uniqueUsers) {
        try {
          await this.sendReengagementEmail(user);
          stats.sent++;
        } catch (error) {
          stats.errors++;
          logger.error('Failed to send re-engagement email', {
            userId: user.id,
            error: error instanceof Error ? error.message : 'Unknown',
          });
        }
      }

      logger.info(`📧 [REENGAGEMENT] Complete: ${stats.sent} sent, ${stats.errors} errors`);
      return stats;
    } catch (error) {
      logger.error('ReengagementService error', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
      throw error;
    }
  }

  /**
   * Send re-engagement email to a specific user
   */
  private async sendReengagementEmail(user: User): Promise<void> {
    // Calculate days since last login
    const lastLogin = user.lastLoginAt || user.createdAt;
    const daysSinceLastLogin = Math.floor(
      (Date.now() - new Date(lastLogin).getTime()) / (1000 * 60 * 60 * 24)
    );

    // Get user's projects
    const projects = await this.projectRepo.find({
      where: {
        workspace: { owner: { id: user.id } }
      },
      relations: ['workspace', 'tasks'],
      take: 5,
    });

    // Get user's credit balance
    const credits = await this.creditsRepo.findOne({
      where: { user: { id: user.id } },
    });

    // Format projects for email
    const projectsForEmail = projects.map(project => ({
      name: project.name,
      lastActivity: this.formatRelativeDate(project.updatedAt),
      pendingTasks: project.tasks?.filter(t => t.status === 'pending').length || 0,
    }));

    // Send the email
    await emailService.sendReengagementEmail({
      userEmail: user.email,
      userName: user.name || user.email.split('@')[0],
      daysSinceLastLogin,
      projects: projectsForEmail,
      creditsRemaining: Math.floor(credits?.balance || 0),
    });

    // Update last re-engagement email timestamp
    user.lastReengagementEmail = new Date();
    await this.userRepo.save(user);
  }

  /**
   * Format date as relative string (e.g., "5 days ago")
   */
  private formatRelativeDate(date: Date): string {
    const now = new Date();
    const diff = now.getTime() - new Date(date).getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days} days ago`;
    if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
    return `${Math.floor(days / 30)} months ago`;
  }
}

export const reengagementService = new ReengagementService();
