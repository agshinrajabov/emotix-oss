import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';
import { AppDataSource } from '../config/database';
import { UserQuota } from '../models/UserQuota';
import { Workspace } from '../models/Workspace';
import { Subscription } from '../models/Subscription';
import { logger } from '../config/logger';
import { PlanLimitsService } from '../services/PlanLimitsService';

/**
 * Usage Limits Middleware
 * 
 * Enforces usage limits based on user's subscription plan
 * Returns 402 Payment Required if limit exceeded
 */

type ResourceType = 'task' | 'agent' | 'project' | 'chat_message' | 'api_call';

interface UsageLimitConfig {
  maxTasksPerMonth: number;
  maxChatMessagesPerMonth: number;
  maxAgents: number;
  maxProjects: number;
  maxWorkspaces: number;
  maxTaskWeightPerMonth: number; // NEW: Task weight limit
}

/**
 * Get usage limits for a given plan tier.
 * Reads from PlanLimitsService (single source of truth → CreditConfig DB).
 */
async function getUserLimits(planTier: string): Promise<UsageLimitConfig> {
  const limits = await PlanLimitsService.getLimits(planTier);
  return {
    maxTasksPerMonth: limits.maxTasksPerMonth,
    maxChatMessagesPerMonth: limits.maxChatMessagesPerMonth,
    maxAgents: limits.maxAgents,
    maxProjects: limits.maxProjects,
    maxWorkspaces: limits.maxWorkspaces,
    maxTaskWeightPerMonth: limits.maxTaskWeightPerMonth,
  };
}

/**
 * Check if resource limit is exceeded
 */
function checkResourceLimit(
  resourceType: ResourceType,
  quota: UserQuota,
  limits: UsageLimitConfig
): boolean {
  switch (resourceType) {
    case 'task':
      return limits.maxTasksPerMonth !== -1 && quota.tasksUsed >= limits.maxTasksPerMonth;
    
    case 'chat_message':
      return limits.maxChatMessagesPerMonth !== -1 && quota.chatMessagesUsed >= limits.maxChatMessagesPerMonth;
    
    case 'agent':
      return limits.maxAgents !== -1 && quota.agentsCreated >= limits.maxAgents;
    
    case 'project':
      return limits.maxProjects !== -1 && quota.projectsCreated >= limits.maxProjects;
    
    case 'api_call':
      // No specific API call limit for now, just log
      return false;
    
    default:
      return false;
  }
}

/**
 * Get current usage for a resource
 */
function getCurrentUsage(resourceType: ResourceType, quota: UserQuota): number {
  switch (resourceType) {
    case 'task':
      return quota.tasksUsed;
    case 'chat_message':
      return quota.chatMessagesUsed;
    case 'agent':
      return quota.agentsCreated;
    case 'project':
      return quota.projectsCreated;
    case 'api_call':
      return quota.apiCallsUsed;
    default:
      return 0;
  }
}

/**
 * Get resource limit
 */
function getResourceLimit(resourceType: ResourceType, limits: UsageLimitConfig): number {
  switch (resourceType) {
    case 'task':
      return limits.maxTasksPerMonth;
    case 'chat_message':
      return limits.maxChatMessagesPerMonth;
    case 'agent':
      return limits.maxAgents;
    case 'project':
      return limits.maxProjects;
    default:
      return 0;
  }
}

/**
 * Check if user has exceeded usage limit for a specific resource
 */
export const checkUsageLimit = (resourceType: ResourceType) => {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.userId;
      
      if (!userId) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }

      // Get workspace ID from request (can be in params, body, or query)
      const workspaceId = req.params.workspaceId || req.body.workspaceId || req.query.workspaceId;

      if (!workspaceId) {
        // If no workspace specified, check user-level limits
        logger.warn('No workspace ID provided for usage check', {
          userId,
          resourceType,
        });
        next();
        return;
      }

      // Get current quota
      const quotaRepo = AppDataSource.getRepository(UserQuota);
      const workspaceRepo = AppDataSource.getRepository(Workspace);

      // Get current period (start of month to end of month)
      const now = new Date();
      const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);

      let quota = await quotaRepo.findOne({
        where: {
          user: { id: userId },
          workspace: { id: workspaceId as string },
          periodStart,
        },
      });

      // If quota doesn't exist, create it
      if (!quota) {
        const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
        
        quota = quotaRepo.create({
          user: { id: userId },
          workspace: { id: workspaceId as string },
          periodStart,
          periodEnd,
          tasksUsed: 0,
          tokensUsed: 0,
          chatMessagesUsed: 0,
          apiCallsUsed: 0,
          agentsCreated: 0,
          projectsCreated: 0,
          totalCostUsd: 0,
        });
        await quotaRepo.save(quota);
      }

      // Get workspace and user's plan limits
      const workspace = await workspaceRepo.findOne({
        where: { id: workspaceId as string },
        relations: ['owner'],
      });

      if (!workspace) {
        res.status(404).json({ error: 'Workspace not found' });
        return;
      }

      // Get usage limits for user's plan
      // Get actual plan tier from subscription
      const subscriptionRepo = AppDataSource.getRepository(Subscription);
      const subscription = await subscriptionRepo.findOne({
        where: {
          user: { id: userId },
          workspace: { id: workspaceId as string },
        },
      });

      const planTier = subscription?.planTier || 'free';

      const limits = await getUserLimits(planTier);

      // Check specific resource limit
      const isLimitExceeded = checkResourceLimit(resourceType, quota, limits);

      if (isLimitExceeded) {
        const currentUsage = getCurrentUsage(resourceType, quota);
        const limit = getResourceLimit(resourceType, limits);
        const now = new Date();
        const resetDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const daysUntilReset = Math.ceil((resetDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        const nextTier = getNextTier(planTier);
        const resourceLabel = getResourceLabel(resourceType);

        logger.warn('Usage limit exceeded', {
          userId,
          workspaceId,
          resourceType,
          currentUsage,
          limit,
          planTier,
        });

        res.status(402).json({
          error: 'Usage limit exceeded',
          code: 'LIMIT_EXCEEDED',
          message: `You've reached your ${planTier.toUpperCase()} plan limit for ${resourceLabel}`,
          details: {
            resourceType,
            currentUsage,
            limit,
            planTier,
            daysUntilReset,
          },
          options: [
            {
              id: 'upgrade',
              title: `Upgrade to ${nextTier}`,
              description: getResourceUpgradeDescription(resourceType, planTier, limits),
              recommended: true,
              benefits: getUpgradeBenefits(planTier),
              action: {
                type: 'upgrade_plan',
                url: '/pricing',
                targetPlan: nextTier.toLowerCase(),
              },
            },
            {
              id: 'wait',
              title: 'Wait for next month',
              description: `Your ${resourceLabel} limit resets in ${daysUntilReset} day${daysUntilReset !== 1 ? 's' : ''}`,
              action: {
                type: 'wait_for_reset',
                resetDate: resetDate.toISOString(),
                daysRemaining: daysUntilReset,
              },
            },
          ],
        });
        return;
      }

      // Attach quota and limits to request for later use
      (req as any).quota = quota;
      (req as any).limits = limits;

      next();
    } catch (error) {
      logger.error('Usage limit check failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: req.userId,
        resourceType,
      });
      
      // Don't block request on error, just log and continue
      next();
    }
  };
};

/**
 * 💰 Check task weight limit (NEW!)
 * Prevents abuse by limiting task complexity, not just task count
 */
export const checkTaskWeightLimit = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.userId!;
    const workspaceId = req.body.workspaceId || req.body.projectId; // projectId will be converted to workspaceId
    
    // Only check for task creation requests
    if (!req.body.title) {
      return next(); // Not a task creation, skip
    }
    
    // Import TaskWeightCalculator dynamically to avoid circular dependency
    const { TaskWeightCalculator } = await import('../services/TaskWeightCalculator');
    
    // Estimate weight for this new task
    const estimatedWeight = await TaskWeightCalculator.estimateWeight(req.body);
    
    // Get user's workspace for quota lookup
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    let workspace: Workspace | null = null;
    
    if (workspaceId) {
      workspace = await workspaceRepo.findOne({ where: { id: workspaceId } });
    } else if (req.body.projectId) {
      // Get workspace from project
      const { Project } = await import('../models/Project');
      const projectRepo = AppDataSource.getRepository(Project);
      const project = await projectRepo.findOne({
        where: { id: req.body.projectId },
        relations: ['workspace'],
      });
      workspace = project?.workspace || null;
    }
    
    if (!workspace) {
      // Can't check without workspace, allow for now
      logger.warn('Task weight check skipped: workspace not found', {
        userId,
        workspaceId: workspaceId || 'unknown',
      });
      return next();
    }
    
    // Get current usage
    const quotaRepo = AppDataSource.getRepository(UserQuota);
    const quota = await quotaRepo.findOne({
      where: {
        user: { id: userId },
        workspace: { id: workspace.id },
      },
    });
    
    if (!quota) {
      // No quota record yet, allow (will be created on first task)
      logger.info('Task weight check skipped: no quota record', {
        userId,
        workspaceId: workspace.id,
      });
      return next();
    }
    
    // Get limits
    const subscriptionRepo = AppDataSource.getRepository(Subscription);
    const subscription = await subscriptionRepo.findOne({
      where: {
        user: { id: userId },
        workspace: { id: workspace.id },
      },
    });
    
    const planTier = subscription?.planTier || 'free';
    const limits = await getUserLimits(planTier);
    
    const currentWeight = quota.taskWeightUsed || 0;
    const maxWeight = limits.maxTaskWeightPerMonth;
    const newTotal = currentWeight + estimatedWeight;
    const percentage = maxWeight > 0 ? (currentWeight / maxWeight) * 100 : 0;
    
    // TIER 1: Soft Warning (80-95%)
    if (percentage >= 80 && percentage < 95 && newTotal <= maxWeight) {
      (req as any).weightWarning = {
        status: 'warning',
        currentWeight: parseFloat(currentWeight.toFixed(2)),
        maxWeight,
        percentage: parseFloat(percentage.toFixed(1)),
        remainingWeight: parseFloat((maxWeight - currentWeight).toFixed(2)),
        estimatedWeight: parseFloat(estimatedWeight.toFixed(2)),
      };
      
      logger.warn('⚠️ Task weight approaching limit', {
        userId,
        workspaceId: workspace.id,
        planTier,
        currentWeight,
        maxWeight,
        percentage: percentage.toFixed(1),
        estimatedWeight,
      });
      
      return next(); // Allow, but with warning
    }
    
    // TIER 2: Hard Block (>100%)
    if (maxWeight > 0 && maxWeight !== -1 && newTotal > maxWeight) {
      const overage = newTotal - maxWeight;
      const now = new Date();
      const resetDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      const daysUntilReset = Math.ceil((resetDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      
      logger.warn('❌ Task weight limit exceeded', {
        userId,
        workspaceId: workspace.id,
        planTier,
        currentWeight,
        maxWeight,
        estimatedWeight,
        overage,
      });
      
      // TIER 3: Enterprise Required (>200% of limit)
      if (estimatedWeight > maxWeight * 2) {
        res.status(402).json({
          error: 'Enterprise plan required',
          code: 'ENTERPRISE_REQUIRED',
          details: {
            requestedWeight: parseFloat(estimatedWeight.toFixed(2)),
            currentLimit: maxWeight,
            multiplier: parseFloat((estimatedWeight / maxWeight).toFixed(1)),
          },
          recommendation: {
            title: 'Contact us for Enterprise pricing',
            description: 'Your use case requires unlimited task complexity',
            benefits: [
              'Unlimited task complexity',
              'Unlimited tasks & projects',
              'Dedicated support team',
              'Custom SLA guarantees',
              'Priority processing',
              'Custom integrations',
            ],
            action: {
              type: 'contact_sales',
              url: '/contact-sales',
              email: 'enterprise@emotix.com',
            },
          },
        });
        return;
      }
      
      // Standard block with options
      res.status(402).json({
        error: 'Task complexity limit exceeded',
        code: 'WEIGHT_LIMIT_EXCEEDED',
        details: {
          currentWeight: parseFloat(currentWeight.toFixed(2)),
          maxWeight,
          requestedWeight: parseFloat(estimatedWeight.toFixed(2)),
          overage: parseFloat(overage.toFixed(2)),
          overagePercentage: parseFloat(((overage / maxWeight) * 100).toFixed(1)),
          planTier,
          daysUntilReset,
        },
        options: [
          {
            id: 'upgrade',
            title: `Upgrade to ${getNextTier(planTier)}`,
            description: getUpgradeDescription(planTier),
            recommended: true,
            benefits: getUpgradeBenefits(planTier),
            action: {
              type: 'upgrade_plan',
              url: '/pricing',
              targetPlan: getNextTier(planTier),
            },
          },
          {
            id: 'simplify',
            title: 'Simplify this task',
            description: getSimplificationSuggestion(req.body, estimatedWeight),
            action: {
              type: 'modify_task',
              estimatedSavings: parseFloat((estimatedWeight * 0.4).toFixed(2)),
            },
          },
          {
            id: 'wait',
            title: 'Wait for next month',
            description: `Your limit resets in ${daysUntilReset} days`,
            action: {
              type: 'schedule_task',
              resetDate: resetDate.toISOString(),
              daysRemaining: daysUntilReset,
            },
          },
        ],
      });
      return;
    }
    
    // All good! Attach estimated weight to request for later use
    (req as any).estimatedTaskWeight = parseFloat(estimatedWeight.toFixed(2));
    
    logger.info('✅ Task weight check passed', {
      userId,
      workspaceId: workspace.id,
      planTier,
      estimatedWeight,
      currentWeight,
      maxWeight,
      percentage: percentage.toFixed(1),
    });
    
    next();
    
  } catch (error) {
    logger.error('Task weight check failed', {
      error: error instanceof Error ? error.message : 'Unknown',
      userId: req.userId,
    });
    
    // Don't block on errors, just log
    next();
  }
};

// Helper functions
function getNextTier(currentTier: string): string {
  const tiers: Record<string, string> = {
    'free': 'PRO',
    'pro': 'TEAM',
    'team': 'ENTERPRISE',
  };
  return tiers[currentTier] || 'PRO';
}

function getUpgradeDescription(currentTier: string): string {
  const descriptions: Record<string, string> = {
    'free': 'Get 900 weight (9x more capacity) with PRO plan',
    'pro': 'Get 6000 weight (6.6x more capacity) with TEAM plan',
    'team': 'Get unlimited capacity with ENTERPRISE plan',
  };
  return descriptions[currentTier] || 'Upgrade for more capacity';
}

function getUpgradeBenefits(currentTier: string): string[] {
  if (currentTier === 'free') {
    return [
      '900 weight limit (9x more)',
      '300 tasks/month (6x more)',
      '15 agents (3x more)',
      'Priority support',
      'Advanced analytics',
    ];
  }
  
  if (currentTier === 'pro') {
    return [
      '6000 weight limit (6.6x more)',
      '1500 tasks/month (5x more)',
      'Unlimited agents',
      'API access',
      'Team collaboration',
    ];
  }
  
  return ['Contact sales for custom pricing'];
}

function getResourceLabel(resourceType: ResourceType): string {
  const labels: Record<ResourceType, string> = {
    task: 'tasks',
    chat_message: 'chat messages',
    agent: 'agents',
    project: 'projects',
    api_call: 'API calls',
  };
  return labels[resourceType] || resourceType;
}

function getResourceUpgradeDescription(resourceType: ResourceType, planTier: string, currentLimits: UsageLimitConfig): string {
  const multipliers: Record<string, Record<ResourceType, string>> = {
    free: {
      task: '300 tasks/month (6x more)',
      chat_message: '1,000 messages/month (10x more)',
      agent: '15 agents (3x more)',
      project: 'Unlimited projects',
      api_call: 'Higher API limits',
    },
    pro: {
      task: '1,500 tasks/month (5x more)',
      chat_message: '5,000 messages/month (5x more)',
      agent: 'Unlimited agents',
      project: 'Unlimited projects',
      api_call: 'Higher API limits',
    },
    team: {
      task: 'Unlimited tasks',
      chat_message: 'Unlimited messages',
      agent: 'Unlimited agents',
      project: 'Unlimited projects',
      api_call: 'Unlimited API calls',
    },
  };
  return multipliers[planTier]?.[resourceType] || 'More capacity with the next plan';
}

function getSimplificationSuggestion(taskData: any, currentWeight: number): string {
  const text = `${taskData.title || ''} ${taskData.description || ''}`.toLowerCase();
  
  if (text.includes('survey') && text.match(/\d+\s*response/)) {
    const responseMatch = text.match(/(\d+)\s*response/);
    const responses = responseMatch ? parseInt(responseMatch[1]) : 100;
    const reducedResponses = Math.floor(responses / 2);
    return `Reduce survey from ${responses} to ${reducedResponses} responses (~${Math.floor(currentWeight / 2)} weight)`;
  }
  
  if (text.includes('interview') && text.match(/\d+\s*interview/)) {
    const interviewMatch = text.match(/(\d+)\s*interview/);
    const interviews = interviewMatch ? parseInt(interviewMatch[1]) : 10;
    const reducedInterviews = Math.floor(interviews / 2);
    return `Reduce from ${interviews} to ${reducedInterviews} interviews (~${Math.floor(currentWeight / 2)} weight)`;
  }
  
  return `Simplify task scope to reduce complexity (~${Math.floor(currentWeight * 0.6)} weight)`;
};

