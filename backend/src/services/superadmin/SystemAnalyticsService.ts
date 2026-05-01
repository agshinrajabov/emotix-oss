/**
 * System Analytics Service
 * 
 * Handles platform-wide analytics, cost tracking, and reporting for SuperAdmin
 */

import { AppDataSource } from '../../config/database';
import { User } from '../../models/User';
import { Workspace } from '../../models/Workspace';
import { Project } from '../../models/Project';
import { Agent } from '../../models/Agent';
import { Task } from '../../models/Task';
import { ApiUsageLog } from '../../models/ApiUsageLog';
import { UserQuota } from '../../models/UserQuota';
import { Subscription } from '../../models/Subscription';
import { logger } from '../../config/logger';
import { redis } from '../../config/redis';
import { backgroundAgentQueue } from '../../config/queue';
import { Between } from 'typeorm';
import type {
  SystemOverview,
  CostAnalytics,
  UserMetrics,
  RevenueVsCost,
  TopUser,
  SystemHealth,
  SystemDashboard,
  DateRangeFilter,
} from './types';

export class SystemAnalyticsService {
  /**
   * Get complete system dashboard (aggregates all analytics)
   */
  static async getSystemDashboard(dateRange?: DateRangeFilter): Promise<SystemDashboard> {
    logger.info('🔍 SuperAdmin: Fetching system dashboard', { dateRange });

    const [
      overview,
      costAnalytics,
      userMetrics,
      revenueVsCost,
      topUsers,
      systemHealth,
    ] = await Promise.all([
      this.getSystemOverview(dateRange),
      this.getCostAnalytics(dateRange),
      this.getUserMetrics(dateRange),
      this.getRevenueVsCostAnalysis(dateRange),
      this.getTopUsers(dateRange),
      this.getSystemHealth(),
    ]);

    return {
      overview,
      costAnalytics,
      userMetrics,
      revenueVsCost,
      topUsers,
      systemHealth,
    };
  }

  /**
   * Get system overview statistics
   */
  private static async getSystemOverview(_dateRange?: DateRangeFilter): Promise<SystemOverview> {
    const userRepo = AppDataSource.getRepository(User);
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const projectRepo = AppDataSource.getRepository(Project);
    const agentRepo = AppDataSource.getRepository(Agent);
    const taskRepo = AppDataSource.getRepository(Task);

    // Total counts
    const totalUsers = await userRepo.count();
    const totalWorkspaces = await workspaceRepo.count();
    const totalProjects = await projectRepo.count();
    const totalAgents = await agentRepo.count();
    const totalTasks = await taskRepo.count();

    // Active users (created tasks today)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const tasksToday = await taskRepo.count({
      where: {
        createdAt: Between(today, new Date()),
      },
    });
    
    // Get unique user IDs who created tasks today
    const activeUsersToday = tasksToday > 0 
      ? await taskRepo
          .createQueryBuilder('task')
          .select('COUNT(DISTINCT workspace.ownerId)', 'count')
          .leftJoin('task.project', 'project')
          .leftJoin('project.workspace', 'workspace')
          .where('task.createdAt >= :today', { today })
          .getRawOne()
          .then(result => parseInt(result.count) || 0)
      : 0;

    // New users this month
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const newUsersThisMonth = await userRepo.count({
      where: {
        createdAt: Between(startOfMonth, new Date()),
      },
    });

    // New users this week
    const startOfWeek = new Date();
    startOfWeek.setDate(startOfWeek.getDate() - 7);
    startOfWeek.setHours(0, 0, 0, 0);

    const newUsersThisWeek = await userRepo.count({
      where: {
        createdAt: Between(startOfWeek, new Date()),
      },
    });

    // New users today
    const newUsersToday = await userRepo.count({
      where: {
        createdAt: Between(today, new Date()),
      },
    });

    // Active users = users who have at least one task
    const activeUsers = await taskRepo
      .createQueryBuilder('task')
      .select('COUNT(DISTINCT workspace.ownerId)', 'count')
      .leftJoin('task.project', 'project')
      .leftJoin('project.workspace', 'workspace')
      .getRawOne()
      .then(result => parseInt(result.count) || 0);

    return {
      totalUsers,
      totalWorkspaces,
      totalProjects,
      totalAgents,
      totalTasks,
      activeUsers,
      newUsersThisMonth,
      newUsersThisWeek,
      newUsersToday,
      activeUsersToday,
    };
  }

  /**
   * Get cost analytics
   */
  private static async getCostAnalytics(dateRange?: DateRangeFilter): Promise<CostAnalytics> {
    const apiUsageLogRepo = AppDataSource.getRepository(ApiUsageLog);

    let query = apiUsageLogRepo.createQueryBuilder('log');

    if (dateRange) {
      query = query.where('log.createdAt BETWEEN :startDate AND :endDate', {
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
      });
    }

    const logs = await query.getMany();

    // Calculate totals
    let totalCost = 0;
    let totalTokens = 0;
    const modelBreakdown: Record<string, { calls: number; tokens: number; cost: number }> = {};
    const apiTypeBreakdown: Record<string, { calls: number; cost: number }> = {};

    for (const log of logs) {
      const cost = Number(log.totalCost);
      totalCost += cost;
      totalTokens += log.totalTokens;

      // Model breakdown
      if (!modelBreakdown[log.model]) {
        modelBreakdown[log.model] = { calls: 0, tokens: 0, cost: 0 };
      }
      modelBreakdown[log.model].calls++;
      modelBreakdown[log.model].tokens += log.totalTokens;
      modelBreakdown[log.model].cost += cost;

      // API type breakdown
      if (!apiTypeBreakdown[log.apiType]) {
        apiTypeBreakdown[log.apiType] = { calls: 0, cost: 0 };
      }
      apiTypeBreakdown[log.apiType].calls++;
      apiTypeBreakdown[log.apiType].cost += cost;
    }

    return {
      totalCost,
      totalTokens,
      totalCalls: logs.length,
      avgCostPerCall: logs.length > 0 ? totalCost / logs.length : 0,
      avgTokensPerCall: logs.length > 0 ? totalTokens / logs.length : 0,
      modelBreakdown,
      apiTypeBreakdown,
    };
  }

  /**
   * Get user metrics
   */
  private static async getUserMetrics(_dateRange?: DateRangeFilter): Promise<UserMetrics> {
    const userRepo = AppDataSource.getRepository(User);
    const quotaRepo = AppDataSource.getRepository(UserQuota);
    const subscriptionRepo = AppDataSource.getRepository(Subscription);

    const totalUsers = await userRepo.count();

    // Get plan distribution
    const subscriptions = await subscriptionRepo.find({ where: { status: 'active' } });
    const planDistribution = {
      free: 0,
      pro: 0,
      team: 0,
      enterprise: 0,
    };

    for (const sub of subscriptions) {
      const plan = sub.planTier.toLowerCase();
      if (plan in planDistribution) {
        planDistribution[plan as keyof typeof planDistribution]++;
      }
    }

    // Default to free for users without subscription
    planDistribution.free = totalUsers - subscriptions.length;

    // Get aggregate usage from quotas
    const quotas = await quotaRepo.find();
    
    let totalTasksUsed = 0;
    let totalTokensUsed = 0;
    let totalChatMessagesUsed = 0;

    for (const quota of quotas) {
      totalTasksUsed += quota.tasksUsed || 0;
      totalTokensUsed += Number(quota.tokensUsed || 0);
      totalChatMessagesUsed += quota.chatMessagesUsed || 0;
    }

    const avgTasksPerUser = totalUsers > 0 ? (totalTasksUsed / totalUsers).toFixed(2) : '0.00';
    const avgProjectsPerUser = totalUsers > 0 ? (quotas.reduce((sum, q) => sum + (q.projectsCreated || 0), 0) / totalUsers).toFixed(2) : '0.00';
    const avgTokensPerUser = totalUsers > 0 ? Math.round(totalTokensUsed / totalUsers) : 0;

    return {
      totalUsers,
      planDistribution,
      totalTasksUsed,
      totalTokensUsed,
      totalChatMessagesUsed,
      avgTasksPerUser,
      avgProjectsPerUser,
      avgTokensPerUser,
    };
  }

  /**
   * Get revenue vs cost analysis
   */
  private static async getRevenueVsCostAnalysis(dateRange?: DateRangeFilter): Promise<RevenueVsCost> {
    const subscriptionRepo = AppDataSource.getRepository(Subscription);
    const apiUsageLogRepo = AppDataSource.getRepository(ApiUsageLog);

    // Calculate total revenue from active subscriptions
    const subscriptions = await subscriptionRepo.find({ where: { status: 'active' } });
    
    const PLAN_PRICES: Record<string, number> = {
      free: 0,
      pro: 29,
      team: 99,
      enterprise: 499,
    };

    let totalRevenue = 0;
    for (const sub of subscriptions) {
      const plan = sub.planTier.toLowerCase();
      totalRevenue += PLAN_PRICES[plan] || 0;
    }

    // Calculate total costs
    let query = apiUsageLogRepo.createQueryBuilder('log');
    
    if (dateRange) {
      query = query.where('log.createdAt BETWEEN :startDate AND :endDate', {
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
      });
    }

    const logs = await query.getMany();
    const totalCosts = logs.reduce((sum, log) => sum + Number(log.totalCost), 0);

    const grossProfit = totalRevenue - totalCosts;
    const profitMargin = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;

    return {
      totalRevenue,
      totalCosts,
      grossProfit,
      profitMargin,
    };
  }

  /**
   * Get top users by usage
   */
  private static async getTopUsers(dateRange?: DateRangeFilter): Promise<TopUser[]> {
    const quotaRepo = AppDataSource.getRepository(UserQuota);
    const apiUsageLogRepo = AppDataSource.getRepository(ApiUsageLog);
    const subscriptionRepo = AppDataSource.getRepository(Subscription);

    // Get all users with quotas
    const quotas = await quotaRepo.find({
      relations: ['user'],
      order: { tasksUsed: 'DESC' },
      take: 10,
    });

    const topUsers: TopUser[] = [];

    for (const quota of quotas) {
      if (!quota.user) continue;

      // Get total cost for this user
      let costQuery = apiUsageLogRepo
        .createQueryBuilder('log')
        .where('log.user_id = :userId', { userId: quota.user.id });

      if (dateRange) {
        costQuery = costQuery.andWhere('log.createdAt BETWEEN :startDate AND :endDate', {
          startDate: dateRange.startDate,
          endDate: dateRange.endDate,
        });
      }

      const logs = await costQuery.getMany();
      const totalCost = logs.reduce((sum, log) => sum + Number(log.totalCost), 0);

      // Get plan tier
      const subscription = await subscriptionRepo.findOne({
        where: { user: { id: quota.user.id }, status: 'active' },
      });

      topUsers.push({
        userId: quota.user.id,
        userEmail: quota.user.email,
        tasksUsed: quota.tasksUsed || 0,
        tokensUsed: Number(quota.tokensUsed || 0),
        chatMessagesUsed: quota.chatMessagesUsed || 0,
        totalCost,
        planTier: subscription?.planTier.toUpperCase() || 'FREE',
      });
    }

    return topUsers;
  }

  /**
   * Get system health metrics
   */
  private static async getSystemHealth(): Promise<SystemHealth> {
    try {
      // Check database connection
      const databaseStatus = AppDataSource.isInitialized ? 'connected' : 'disconnected';

      // Get API call stats for last 24 hours
      const apiUsageLogRepo = AppDataSource.getRepository(ApiUsageLog);
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const last24hLogs = await apiUsageLogRepo
        .createQueryBuilder('log')
        .where('log.createdAt >= :yesterday', { yesterday })
        .getMany();

      const totalCallsLast24h = last24hLogs.length;
      
      // Calculate error rate (logs with errors)
      const errorLogs = last24hLogs.filter(log => log.status === 'error');
      const errorRate = totalCallsLast24h > 0 ? (errorLogs.length / totalCallsLast24h) * 100 : 0;

      // Calculate rate limit rate (assumed from status or custom field)
      const rateLimitRate = 0; // TODO: Implement rate limit tracking

      // Calculate average response time
      const avgResponseTime = last24hLogs.length > 0
        ? last24hLogs.reduce((sum, log) => sum + (log.executionTimeMs || 0), 0) / last24hLogs.length
        : 0;

      // Determine overall health status
      let status: 'healthy' | 'degraded' | 'critical';
      if (errorRate < 1 && avgResponseTime < 2000) {
        status = 'healthy';
      } else if (errorRate < 5 && avgResponseTime < 5000) {
        status = 'degraded';
      } else {
        status = 'critical';
      }

      // Check Redis connection
      let redisStatus: string;
      try {
        const pong = await redis.ping();
        redisStatus = pong === 'PONG' ? 'healthy' : 'degraded';
      } catch {
        redisStatus = 'down';
      }

      // Check Bull queue health
      let queueStatus: string;
      try {
        const isPaused = await backgroundAgentQueue.isPaused();
        const failedCount = await backgroundAgentQueue.getFailedCount();
        if (isPaused) {
          queueStatus = 'degraded';
        } else if (failedCount > 50) {
          queueStatus = 'degraded';
        } else {
          queueStatus = 'healthy';
        }
      } catch {
        queueStatus = 'down';
      }

      return {
        errorRate,
        rateLimitRate,
        avgResponseTime,
        totalCallsLast24h,
        status,
        databaseStatus,
        redisStatus,
        queueStatus,
      };
    } catch (error) {
      logger.error('Failed to get system health', { error });
      return {
        errorRate: 100,
        rateLimitRate: 0,
        avgResponseTime: 0,
        totalCallsLast24h: 0,
        status: 'critical',
        databaseStatus: 'error',
        redisStatus: 'unknown',
        queueStatus: 'unknown',
      };
    }
  }

  /**
   * Get platform cost summary
   */
  static async getPlatformCostSummary(days: number = 30) {
    const { CostAnalyticsService } = await import('../CostAnalyticsService');
    return CostAnalyticsService.getPlatformCostSummary(days);
  }

  /**
   * Get background agent cost breakdown
   */
  static async getBackgroundAgentCostBreakdown(days: number = 30) {
    const { CostAnalyticsService } = await import('../CostAnalyticsService');
    return CostAnalyticsService.getBackgroundAgentCostBreakdown(days);
  }

  /**
   * Get task weight analytics
   */
  static async getTaskWeightAnalytics(days: number = 30) {
    try {
      const taskRepo = AppDataSource.getRepository(Task);
      const quotaRepo = AppDataSource.getRepository(UserQuota);

      const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      const tasks = await taskRepo.find({
        where: {
          createdAt: Between(startDate, new Date()),
        },
        select: ['id', 'estimatedWeight', 'actualWeight', 'actualTokensUsed', 'actualModelUsed', 'priority', 'status'],
      });

      // Group by priority
      const byPriority: Record<string, { count: number; avgEstimated: number; avgActual: number }> = {};

      for (const task of tasks) {
        const priority = task.priority || 'medium';
        if (!byPriority[priority]) {
          byPriority[priority] = { count: 0, avgEstimated: 0, avgActual: 0 };
        }
        byPriority[priority].count++;
        byPriority[priority].avgEstimated += task.estimatedWeight || 0;
        byPriority[priority].avgActual += task.actualWeight || 0;
      }

      // Calculate averages
      for (const priority in byPriority) {
        const data = byPriority[priority];
        data.avgEstimated = data.count > 0 ? data.avgEstimated / data.count : 0;
        data.avgActual = data.count > 0 ? data.avgActual / data.count : 0;
      }

      // Group by model
      const byModel: Record<string, { count: number; avgWeight: number; avgTokens: number }> = {};

      for (const task of tasks) {
        const model = task.actualModelUsed || 'unknown';
        if (!byModel[model]) {
          byModel[model] = { count: 0, avgWeight: 0, avgTokens: 0 };
        }
        byModel[model].count++;
        byModel[model].avgWeight += task.actualWeight || 0;
        byModel[model].avgTokens += task.actualTokensUsed || 0;
      }

      // Calculate averages
      for (const model in byModel) {
        const data = byModel[model];
        data.avgWeight = data.count > 0 ? data.avgWeight / data.count : 0;
        data.avgTokens = data.count > 0 ? data.avgTokens / data.count : 0;
      }

      // Get total weight used across all users
      const quotas = await quotaRepo.find();
      const totalWeightUsed = quotas.reduce((sum, q) => sum + (q.taskWeightUsed || 0), 0);
      const avgWeightPerUser = quotas.length > 0 ? totalWeightUsed / quotas.length : 0;

      return {
        totalTasks: tasks.length,
        byPriority,
        byModel,
        weightStats: {
          totalWeightUsed,
          avgWeightPerUser,
        },
      };
    } catch (error) {
      logger.error('Task weight analytics error', { error });
      throw error;
    }
  }

  /**
   * Get detailed cost breakdown by various dimensions
   */
  static async getDetailedCostBreakdown(params: {
    startDate?: string;
    endDate?: string;
    groupBy: 'model' | 'apiType' | 'user' | 'workspace';
  }) {
    try {
      const apiUsageLogRepo = AppDataSource.getRepository(ApiUsageLog);

      // Parse dates or default to last 30 days
      const endDate = params.endDate ? new Date(params.endDate) : new Date();
      const startDate = params.startDate 
        ? new Date(params.startDate) 
        : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      // Build query based on groupBy
      let groupByColumn: string;
      let selectAlias: string;

      switch (params.groupBy) {
        case 'model':
          groupByColumn = 'log.model';
          selectAlias = 'model';
          break;
        case 'apiType':
          groupByColumn = 'log.apiType';
          selectAlias = 'apiType';
          break;
        case 'user':
          groupByColumn = 'log.user_id';
          selectAlias = 'userId';
          break;
        case 'workspace':
          groupByColumn = 'log.workspace_id';
          selectAlias = 'workspaceId';
          break;
        default:
          throw new Error(`Invalid groupBy value: ${params.groupBy}`);
      }

      const results = await apiUsageLogRepo
        .createQueryBuilder('log')
        .select([
          `${groupByColumn} as "${selectAlias}"`,
          'COUNT(*) as "calls"',
          'SUM(log.totalTokens) as "totalTokens"',
          'SUM(log.totalCost) as "totalCost"',
        ])
        .where('log.createdAt BETWEEN :startDate AND :endDate', { startDate, endDate })
        .groupBy(groupByColumn)
        .orderBy('"totalCost"', 'DESC')
        .getRawMany();

      // Format results
      const breakdown = results.map(r => ({
        [selectAlias]: r[selectAlias] || 'unknown',
        calls: parseInt(r.calls),
        totalTokens: parseInt(r.totalTokens) || 0,
        totalCost: parseFloat(r.totalCost) || 0,
        avgCostPerCall: r.calls > 0 ? parseFloat(r.totalCost) / parseInt(r.calls) : 0,
      }));

      return {
        startDate,
        endDate,
        groupBy: params.groupBy,
        breakdown,
        summary: {
          totalCalls: breakdown.reduce((sum, b) => sum + b.calls, 0),
          totalTokens: breakdown.reduce((sum, b) => sum + b.totalTokens, 0),
          totalCost: breakdown.reduce((sum, b) => sum + b.totalCost, 0),
        },
      };
    } catch (error) {
      logger.error('Detailed cost breakdown error', { error });
      throw error;
    }
  }

  /**
   * Get real-time tracking status
   */
  static async getRealTimeTrackingStatus() {
    try {
      const apiUsageLogRepo = AppDataSource.getRepository(ApiUsageLog);

      // Last 24 hours
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const last24hLogs = await apiUsageLogRepo
        .createQueryBuilder('log')
        .where('log.createdAt >= :yesterday', { yesterday })
        .getMany();

      const totalCalls = last24hLogs.length;
      const totalCost = last24hLogs.reduce((sum, log) => sum + Number(log.totalCost), 0);
      const totalTokens = last24hLogs.reduce((sum, log) => sum + log.totalTokens, 0);

      // Group by API type
      const byApiType: Record<string, { calls: number; cost: number }> = {};
      
      for (const log of last24hLogs) {
        if (!byApiType[log.apiType]) {
          byApiType[log.apiType] = { calls: 0, cost: 0 };
        }
        byApiType[log.apiType].calls++;
        byApiType[log.apiType].cost += Number(log.totalCost);
      }

      // Get most recent calls
      const recentCalls = await apiUsageLogRepo.find({
        order: { createdAt: 'DESC' },
        take: 20,
        select: ['id', 'apiType', 'model', 'totalCost', 'totalTokens', 'createdAt', 'executionTimeMs'],
      });

      return {
        last24Hours: {
          totalCalls,
          totalCost,
          totalTokens,
          avgCostPerCall: totalCalls > 0 ? totalCost / totalCalls : 0,
        },
        byApiType,
        recentCalls: recentCalls.map(c => ({
          id: c.id,
          apiType: c.apiType,
          model: c.model,
          cost: Number(c.totalCost),
          tokens: c.totalTokens,
          timestamp: c.createdAt,
          executionTime: c.executionTimeMs,
        })),
      };
    } catch (error) {
      logger.error('Real-time tracking status error', { error });
      throw error;
    }
  }

  /**
   * Get model usage statistics
   */
  static async getModelUsageStats(params: {
    startDate?: string;
    endDate?: string;
    model?: string;
  }) {
    try {
      const apiUsageLogRepo = AppDataSource.getRepository(ApiUsageLog);

      // Parse dates or default to last 30 days
      const endDate = params.endDate ? new Date(params.endDate) : new Date();
      const startDate = params.startDate 
        ? new Date(params.startDate) 
        : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      // Build query
      let query = apiUsageLogRepo
        .createQueryBuilder('log')
        .where('log.createdAt BETWEEN :startDate AND :endDate', { startDate, endDate });

      if (params.model) {
        query = query.andWhere('log.model = :model', { model: params.model });
      }

      const logs = await query.getMany();

      // Group by model
      const byModel: Record<string, {
        calls: number;
        totalTokens: number;
        totalCost: number;
        avgExecutionTime: number;
        totalExecutionTime: number;
      }> = {};

      for (const log of logs) {
        if (!byModel[log.model]) {
          byModel[log.model] = {
            calls: 0,
            totalTokens: 0,
            totalCost: 0,
            avgExecutionTime: 0,
            totalExecutionTime: 0,
          };
        }
        byModel[log.model].calls++;
        byModel[log.model].totalTokens += log.totalTokens;
        byModel[log.model].totalCost += Number(log.totalCost);
        byModel[log.model].totalExecutionTime += log.executionTimeMs || 0;
      }

      // Calculate averages and efficiency
      const statsWithEfficiency = Object.entries(byModel).map(([model, stats]) => ({
        model,
        calls: stats.calls,
        totalTokens: stats.totalTokens,
        totalCost: stats.totalCost,
        avgCostPerCall: stats.calls > 0 ? stats.totalCost / stats.calls : 0,
        avgTokensPerCall: stats.calls > 0 ? stats.totalTokens / stats.calls : 0,
        avgExecutionTime: stats.calls > 0 ? stats.totalExecutionTime / stats.calls : 0,
        costEfficiency: stats.totalCost > 0 ? stats.totalTokens / stats.totalCost : 0, // Tokens per dollar
      }));

      // Sort by total cost
      statsWithEfficiency.sort((a, b) => b.totalCost - a.totalCost);

      return {
        startDate,
        endDate,
        models: statsWithEfficiency,
        summary: {
          totalCalls: statsWithEfficiency.reduce((sum, s) => sum + s.calls, 0),
          totalCost: statsWithEfficiency.reduce((sum, s) => sum + s.totalCost, 0),
          totalTokens: statsWithEfficiency.reduce((sum, s) => sum + s.totalTokens, 0),
        },
      };
    } catch (error) {
      logger.error('Model usage stats error', { error });
      throw error;
    }
  }
}
