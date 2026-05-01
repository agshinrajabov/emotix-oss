import { Router, Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/auth';
import { AppDataSource } from '../config/database';
import { Subscription } from '../models/Subscription';
import { Agent } from '../models/Agent';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { UserAgentChat } from '../models/UserAgentChat';
import { Between } from 'typeorm';
import { logger } from '../config/logger';
import { PlanLimitsService } from '../services/PlanLimitsService';

const router = Router();

router.use(authenticate);

/**
 * GET /api/usage/:workspaceId
 * Get current usage and limits for a workspace
 */
router.get('/:workspaceId', async (req: AuthRequest, res: Response) => {
  try {
    const { workspaceId } = req.params;

    // Get subscription to determine plan
    const subscriptionRepo = AppDataSource.getRepository(Subscription);
    const subscription = await subscriptionRepo.findOne({
      where: {
        user: { id: req.userId! },
        workspace: { id: workspaceId },
      },
    });

    const planTier = subscription?.planTier || 'free';

    // Get limits from single source of truth (PlanLimitsService → CreditConfig)
    const limits = await PlanLimitsService.getLimits(planTier);

    // Get current usage
    const agentRepo = AppDataSource.getRepository(Agent);
    const projectRepo = AppDataSource.getRepository(Project);
    const taskRepo = AppDataSource.getRepository(Task);
    const chatRepo = AppDataSource.getRepository(UserAgentChat);

    // Count agents
    const agentsCount = await agentRepo.count({
      where: { workspace: { id: workspaceId } },
    });

    // Count projects
    const projectsCount = await projectRepo.count({
      where: { workspace: { id: workspaceId } },
    });

    // Count tasks this month
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const tasksThisMonth = await taskRepo.count({
      where: {
        project: { workspace: { id: workspaceId } },
        createdAt: Between(startOfMonth, endOfMonth),
      },
    });

    // Count chat messages this month
    const chatMessagesThisMonth = await chatRepo.count({
      where: {
        agent: { workspace: { id: workspaceId } },
        timestamp: Between(startOfMonth, endOfMonth),
        senderType: 'user', // Only count user messages
      },
    });

    res.json({
      planTier,
      usage: {
        agents: {
          current: agentsCount,
          limit: limits.maxAgents,
          percentage: (agentsCount / limits.maxAgents) * 100,
        },
        projects: {
          current: projectsCount,
          limit: limits.maxProjects,
          percentage: (projectsCount / limits.maxProjects) * 100,
        },
        tasks: {
          current: tasksThisMonth,
          limit: limits.maxTasksPerMonth,
          percentage: (tasksThisMonth / limits.maxTasksPerMonth) * 100,
        },
        chatMessages: {
          current: chatMessagesThisMonth,
          limit: limits.maxChatMessagesPerMonth,
          percentage: (chatMessagesThisMonth / limits.maxChatMessagesPerMonth) * 100,
        },
      },
      periodStart: startOfMonth.toISOString(),
      periodEnd: endOfMonth.toISOString(),
    });
  } catch (error: any) {
    logger.error('Get usage error', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch usage' });
  }
});

export default router;

