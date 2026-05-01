/**
 * User Management Service
 * 
 * Handles user lifecycle, CRUD operations, and quota management for SuperAdmin
 */

import { AppDataSource } from '../../config/database';
import { User } from '../../models/User';
import { UserQuota } from '../../models/UserQuota';
import { Workspace } from '../../models/Workspace';
import { Project } from '../../models/Project';
import { Task } from '../../models/Task';
import { Agent } from '../../models/Agent';
import { ApiUsageLog } from '../../models/ApiUsageLog';
import { Deliverable } from '../../models/Deliverable';
import { TaskDeliveryPackage } from '../../models/TaskDeliveryPackage';
import { Subscription } from '../../models/Subscription';
import { UIDesign } from '../../models/UIDesign';
import { logger } from '../../config/logger';
import { AdminAuditService } from '../AdminAuditService';
import type { UserAnalytics, UserUpdateData } from './types';

export class UserManagementService {
  /**
   * Get user analytics (usage, quotas, cost summary)
   */
  static async getUserAnalytics(userId: string): Promise<UserAnalytics> {
    const userRepo = AppDataSource.getRepository(User);
    const quotaRepo = AppDataSource.getRepository(UserQuota);
    const logRepo = AppDataSource.getRepository(ApiUsageLog);
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const projectRepo = AppDataSource.getRepository(Project);
    const agentRepo = AppDataSource.getRepository(Agent);
    const taskRepo = AppDataSource.getRepository(Task);

    const user = await userRepo.findOneOrFail({
      where: { id: userId },
    });

    const quota = await quotaRepo.findOne({
      where: { user: { id: userId } },
    });

    // Get user's workspaces
    const workspaces = await workspaceRepo.find({
      where: { ownerId: userId },
    });
    const workspaceIds = workspaces.map(w => w.id);

    // Get projects count
    let projectsCount = 0;
    if (workspaceIds.length > 0) {
      projectsCount = await projectRepo
        .createQueryBuilder('project')
        .where('project.workspaceId IN (:...workspaceIds)', { workspaceIds })
        .getCount();
    }

    // Get agents count
    let agentsCount = 0;
    if (workspaceIds.length > 0) {
      agentsCount = await agentRepo
        .createQueryBuilder('agent')
        .where('agent.workspaceId IN (:...workspaceIds)', { workspaceIds })
        .getCount();
    }

    // Get tasks count
    let tasksCount = 0;
    if (workspaceIds.length > 0) {
      tasksCount = await taskRepo
        .createQueryBuilder('task')
        .leftJoin('task.project', 'project')
        .where('project.workspaceId IN (:...workspaceIds)', { workspaceIds })
        .getCount();
    }

    // T016: SQL aggregate instead of loading 1000 rows into memory
    const costSummary = await logRepo
      .createQueryBuilder('log')
      .select('COALESCE(SUM(log.totalCost), 0)', 'totalCost')
      .addSelect('COALESCE(SUM(log.totalTokens), 0)', 'totalTokens')
      .where('log.user_id = :userId', { userId })
      .getRawOne();

    const totalCost = Number(costSummary?.totalCost || 0);
    const totalTokens = Number(costSummary?.totalTokens || 0);

    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.name || '',
        plan: 'FREE', // TODO: Get from subscription
        createdAt: user.createdAt,
        lastActive: user.updatedAt,
      },
      usage: {
        totalTasks: tasksCount,
        totalProjects: projectsCount,
        totalAgents: agentsCount,
        totalWorkspaces: workspaces.length,
        totalCost,
        totalTokens,
      },
      quota: {
        tasksUsed: quota?.tasksUsed || 0,
        tokensUsed: quota?.tokensUsed || 0,
        chatMessagesUsed: quota?.chatMessagesUsed || 0,
        apiCallsUsed: quota?.apiCallsUsed || 0,
        agentsCreated: quota?.agentsCreated || 0,
        projectsCreated: quota?.projectsCreated || 0,
        taskWeightUsed: Number(quota?.taskWeightUsed || 0),
      },
    };
  }

  /**
   * Get all users with basic stats
   */
  static async getAllUsers(includeDeleted: boolean = false) {
    const userRepo = AppDataSource.getRepository(User);
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const projectRepo = AppDataSource.getRepository(Project);
    const taskRepo = AppDataSource.getRepository(Task);
    const apiUsageLogRepo = AppDataSource.getRepository(ApiUsageLog);
    const subscriptionRepo = AppDataSource.getRepository(Subscription);

    // By default, exclude soft-deleted users
    const queryBuilder = userRepo.createQueryBuilder('user')
      .select(['user.id', 'user.email', 'user.name', 'user.createdAt', 'user.isActive', 'user.isSuperAdmin', 'user.lastLoginAt', 'user.lastLoginIp', 'user.emailVerified', 'user.deletedAt'])
      .orderBy('user.createdAt', 'DESC');

    if (!includeDeleted) {
      queryBuilder.andWhere('user.deletedAt IS NULL');
    }

    const users = await queryBuilder.getMany();

    // Get subscriptions (with user relation) - include stripeCustomerId
    const subscriptions = await subscriptionRepo.find({
      where: { status: 'active' },
      relations: ['user'],
    });
    
    // Map for plan tier
    const subMap = new Map<string, string>(
      subscriptions
        .map(s => [s.user?.id, s.planTier] as [string, string])
        .filter(([id]) => id !== undefined)
    );
    
    // Map for stripe customer ID and subscription details
    const stripeMap = new Map<string, { stripeCustomerId: string; currentPeriodEnd: Date | null }>(
      subscriptions
        .map(s => [s.user?.id, { stripeCustomerId: s.stripeCustomerId, currentPeriodEnd: s.currentPeriodEnd }] as [string, { stripeCustomerId: string; currentPeriodEnd: Date | null }])
        .filter(([id]) => id !== undefined)
    );

    // Get counts for each user
    const usersWithData = await Promise.all(
      users.map(async (user) => {
        // Get user's workspaces
        const workspaces = await workspaceRepo.find({
          where: { ownerId: user.id },
        });
        const workspaceIds = workspaces.map(w => w.id);

        // Get projects count
        let projectsCount = 0;
        if (workspaceIds.length > 0) {
          projectsCount = await projectRepo
            .createQueryBuilder('project')
            .where('project.workspaceId IN (:...workspaceIds)', { workspaceIds })
            .getCount();
        }

        // Get tasks count
        const tasksCount = workspaceIds.length > 0
          ? await taskRepo
              .createQueryBuilder('task')
              .leftJoin('task.project', 'project')
              .leftJoin('project.workspace', 'workspace')
              .where('workspace.ownerId = :userId', { userId: user.id })
              .getCount()
          : 0;

        // Calculate total API cost AND total tokens
        const apiLogs = await apiUsageLogRepo.find({
          where: { user: { id: user.id } },
          select: ['totalCost', 'totalTokens'],
        });
        
        let totalCost = 0;
        let totalTokens = 0;
        apiLogs.forEach(log => {
          totalCost += Number(log.totalCost || 0);
          totalTokens += Number(log.totalTokens || 0);
        });

        // Get subscription info
        const subInfo = stripeMap.get(user.id);

        return {
          id: user.id,
          email: user.email,
          name: user.name || user.email.split('@')[0],
          createdAt: user.createdAt,
          isActive: user.isActive,
          isSuperAdmin: user.isSuperAdmin,
          plan: (subMap.get(user.id) || 'free').toUpperCase() || 'FREE',
          totalCost: Number(totalCost.toFixed(4)), // Round to 4 decimals
          totalTokens, // New field
          projectsUsed: projectsCount,
          tasksUsed: tasksCount,
          // New fields
          lastLoginAt: user.lastLoginAt,
          lastLoginIp: user.lastLoginIp,
          emailVerified: user.emailVerified,
          stripeCustomerId: subInfo?.stripeCustomerId || null,
          subscriptionEndsAt: subInfo?.currentPeriodEnd || null,
        };
      })
    );

    return { data: usersWithData };
  }

  /**
   * Get comprehensive user details
   */
  static async getUserDetails(userId: string) {
    const userRepo = AppDataSource.getRepository(User);
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const quotaRepo = AppDataSource.getRepository(UserQuota);
    const projectRepo = AppDataSource.getRepository(Project);
    const agentRepo = AppDataSource.getRepository(Agent);
    const taskRepo = AppDataSource.getRepository(Task);

    const user = await userRepo.findOne({
      where: { id: userId },
      select: ['id', 'email', 'name', 'createdAt', 'isActive', 'isSuperAdmin'],
    });

    if (!user) {
      throw new Error(`User not found: ${userId}`);
    }

    // Get user workspaces
    const workspaces = await workspaceRepo.find({
      where: { ownerId: userId },
    });
    const workspaceIds = workspaces.map(w => w.id);

    // Get projects with relations
    let projects: Project[] = [];
    if (workspaceIds.length > 0) {
      projects = await projectRepo
        .createQueryBuilder('project')
        .leftJoinAndSelect('project.workspace', 'workspace')
        .where('project.workspaceId IN (:...workspaceIds)', { workspaceIds })
        .orderBy('project.createdAt', 'DESC')
        .take(50)
        .getMany();
    }

    // Get agents
    let agents: Agent[] = [];
    if (workspaceIds.length > 0) {
      agents = await agentRepo
        .createQueryBuilder('agent')
        .where('agent.workspaceId IN (:...workspaceIds)', { workspaceIds })
        .orderBy('agent.createdAt', 'DESC')
        .take(20)
        .getMany();
    }

    // Get tasks with relations (including parent-child hierarchy)
    let tasks: Task[] = [];
    if (workspaceIds.length > 0) {
      tasks = await taskRepo
        .createQueryBuilder('task')
        .leftJoinAndSelect('task.project', 'project')
        .leftJoinAndSelect('project.workspace', 'workspace')
        .select([
          'task.id',
          'task.title',
          'task.status',
          'task.priority',
          'task.createdAt',
          'task.blockedReason',
          'task.parentTaskId',
          'task.order',
          'project.id',
          'project.name',
          'workspace.id',
        ])
        .where('project.workspaceId IN (:...workspaceIds)', { workspaceIds })
        // Order: parent tasks first (NULL parentTaskId), then subtasks grouped by parent
        .orderBy('task.parentTaskId', 'ASC', 'NULLS FIRST')
        .addOrderBy('task.createdAt', 'DESC')
        .addOrderBy('task.order', 'ASC', 'NULLS LAST')
        .take(200) // Increased to accommodate parent-child relationships
        .getMany();
    }

    // Get delivery packages (new report system) with relations
    const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    let deliverables: TaskDeliveryPackage[] = [];
    if (workspaceIds.length > 0) {
      const taskIds = tasks.map(t => t.id);
      if (taskIds.length > 0) {
        deliverables = await packageRepo
          .createQueryBuilder('package')
          .leftJoinAndSelect('package.task', 'task')
          .leftJoinAndSelect('task.project', 'project')
          .leftJoinAndSelect('task.assignedTo', 'agent')
          .where('package.taskId IN (:...taskIds)', { taskIds })
          .orderBy('package.createdAt', 'DESC')
          .take(100)
          .getMany();
      }
    }
    
    // Also get old deliverables for backwards compatibility
    const oldDeliverableRepo = AppDataSource.getRepository(Deliverable);
    let oldDeliverables: Deliverable[] = [];
    if (workspaceIds.length > 0) {
      const taskIds = tasks.map(t => t.id);
      if (taskIds.length > 0) {
        oldDeliverables = await oldDeliverableRepo
          .createQueryBuilder('deliverable')
          .leftJoinAndSelect('deliverable.task', 'task')
          .leftJoinAndSelect('task.project', 'project')
          .where('deliverable.taskId IN (:...taskIds)', { taskIds })
          .orderBy('deliverable.createdAt', 'DESC')
          .take(50)
          .getMany();
      }
    }

    // Get subscription
    const subscriptionRepo = AppDataSource.getRepository(Subscription);
    const subscription = await subscriptionRepo.findOne({
      where: { user: { id: userId } },
      order: { createdAt: 'DESC' },
    });

    // Get user quotas
    const quotas = await quotaRepo.find({
      where: { user: { id: userId } },
      relations: ['workspace'],
    });

    // Calculate stats
    const tasksByStatus = {
      pending: tasks.filter(t => t.status === 'pending').length,
      in_progress: tasks.filter(t => t.status === 'in_progress').length,
      completed: tasks.filter(t => t.status === 'completed').length,
      blocked: tasks.filter(t => t.status === 'blocked').length,
    };

    // Calculate total weight, ensuring it's always a valid number
    const totalWeightUsed = tasks.reduce((sum, task) => {
      const weight = Number(task.actualWeight) || Number(task.estimatedWeight) || 0;
      return sum + (isNaN(weight) ? 0 : weight);
    }, 0);

    const stats = {
      totalWorkspaces: workspaces.length,
      totalProjects: projects.length,
      totalTasks: tasks.length,
      totalAgents: agents.length,
      totalDeliverables: deliverables.length + oldDeliverables.length,
      totalReports: deliverables.length,
      totalOldDeliverables: oldDeliverables.length,
      tasksByStatus,
      totalWeightUsed: Number(totalWeightUsed) || 0, // Ensure it's a number
    };

    // ✅ FIX: Enrich quotas with actual usage stats per workspace
    const enrichedQuotas = quotas.map(quota => {
      const workspaceId = quota.workspace?.id;
      if (!workspaceId) return quota;

      // Get tasks for this specific workspace
      const workspaceTasks = tasks.filter(
        (t: any) => t.project?.workspace?.id === workspaceId
      );
      
      // Get agents for this specific workspace
      const workspaceAgents = agents.filter(
        (a: any) => a.workspaceId === workspaceId
      );

      // Calculate actual task weight used for this workspace
      const workspaceWeightUsed = workspaceTasks.reduce((sum: number, task: any) => {
        const weight = Number(task.actualWeight) || Number(task.estimatedWeight) || 0;
        return sum + (isNaN(weight) ? 0 : weight);
      }, 0);

      return {
        ...quota,
        tasksUsed: workspaceTasks.length,
        agentsUsed: workspaceAgents.length,
        taskWeightUsed: Number(workspaceWeightUsed.toFixed(1)),
      };
    });

    // ✅ NEW: Get cost breakdown per task by model
    const taskIds = tasks.map((t: any) => t.id);
    const taskCosts = await this.getTasksCostBreakdown(taskIds);
    
    // Attach cost breakdowns to tasks
    const tasksWithCosts = tasks.map((task: any) => ({
      ...task,
      costBreakdown: taskCosts[task.id] || null,
    }));

    return {
      user,
      workspaces,
      projects,
      tasks: tasksWithCosts,
      // New delivery packages (reports) - primary deliverables now
      deliverables: deliverables.map(pkg => ({
        id: pkg.id,
        title: pkg.title,
        type: pkg.reportType || 'report',
        status: pkg.status,
        executiveSummary: pkg.executiveSummary,
        artifacts: pkg.artifacts,
        task: pkg.task,
        agentName: pkg.task?.assignedTo?.name,
        agentRole: pkg.task?.assignedTo?.role,
        isPublic: pkg.isPublic,
        shareToken: pkg.shareToken,
        createdAt: pkg.createdAt,
        updatedAt: pkg.updatedAt,
      })),
      // Old deliverables for backwards compatibility
      oldDeliverables: oldDeliverables.map(d => ({
        id: d.id,
        title: d.title,
        type: d.type,
        content: d.content,
        task: d.task,
        createdAt: d.createdAt,
      })),
      subscription: subscription || null,
      quotas: enrichedQuotas,
      stats,
    };
  }

  /**
   * 💰 Get cost breakdown by model for multiple tasks
   * Returns: { [taskId]: { total: number, byModel: { [model]: number } } }
   */
  private static async getTasksCostBreakdown(taskIds: string[]): Promise<Record<string, {
    total: number;
    byModel: Record<string, number>;
  }>> {
    if (taskIds.length === 0) return {};

    const apiLogRepo = AppDataSource.getRepository(ApiUsageLog);
    
    // ✅ Use TypeORM's find() with relations for proper entity mapping
    // This avoids raw SQL column name issues
    const { In } = await import('typeorm');
    
    const logs = await apiLogRepo.find({
      where: { task: { id: In(taskIds) } },
      select: {
        id: true,
        model: true,
        totalCost: true,
        task: { id: true },
      },
      relations: ['task'],
    });
    
    logger.debug('📊 Task cost breakdown query result', {
      taskCount: taskIds.length,
      logCount: logs.length,
      sampleLog: logs[0] ? { taskId: logs[0].task?.id, model: logs[0].model, cost: logs[0].totalCost } : null,
    });
    
    // Aggregate by task
    const result: Record<string, { total: number; byModel: Record<string, number> }> = {};
    
    logs.forEach((log) => {
      const taskId = log.task?.id;
      if (!taskId) return;
      
      const model = log.model || 'unknown';
      const cost = Number(log.totalCost) || 0;
      
      if (!result[taskId]) {
        result[taskId] = { total: 0, byModel: {} };
      }
      
      if (!result[taskId].byModel[model]) {
        result[taskId].byModel[model] = 0;
      }
      
      result[taskId].byModel[model] += cost;
      result[taskId].total += cost;
    });
    
    logger.info('💰 Cost breakdown calculated', {
      tasksWithCost: Object.keys(result).length,
      totalTasks: taskIds.length,
    });
    
    return result;
  }

  /**
   * Soft delete a user (mark as deleted, preserve data for 30 days)
   * 🛡️ SAFE DELETE - Data can be recovered within 30 days
   */
  static async deleteUser(
    userId: string,
    adminId: string,
    context?: { ip?: string; userAgent?: string }
  ) {
    const userRepo = AppDataSource.getRepository(User);

    try {
      const user = await userRepo.findOne({ where: { id: userId } });

      if (!user) {
        throw new Error(`User not found: ${userId}`);
      }

      if (user.deletedAt) {
        throw new Error(`User is already deleted`);
      }

      const beforeState = {
        isActive: user.isActive,
        deletedAt: user.deletedAt,
      };

      logger.info('🗑️ Soft deleting user', { userId, email: user.email, adminId });

      // Mark user as deleted
      user.deletedAt = new Date();
      user.isActive = false; // Also deactivate
      await userRepo.save(user);

      const afterState = {
        isActive: user.isActive,
        deletedAt: user.deletedAt,
      };

      // Log audit
      await AdminAuditService.log({
        adminId,
        action: 'user_deleted',
        targetId: userId,
        targetType: 'user',
        targetName: user.email,
        before: beforeState,
        after: afterState,
        ip: context?.ip,
        userAgent: context?.userAgent,
        success: true,
      });

      logger.info('✅ User soft deleted successfully (30-day recovery period)', {
        userId,
        email: user.email,
        deletedAt: user.deletedAt,
      });

      return {
        success: true,
        message: `User ${user.email} has been deleted. Data will be permanently removed after 30 days.`,
        deletedAt: user.deletedAt,
        recoveryDeadline: new Date(user.deletedAt.getTime() + 30 * 24 * 60 * 60 * 1000),
      };
    } catch (error) {
      // Log failed audit
      await AdminAuditService.log({
        adminId,
        action: 'user_deleted',
        targetId: userId,
        targetType: 'user',
        ip: context?.ip,
        userAgent: context?.userAgent,
        success: false,
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Permanently delete a soft-deleted user (irreversible cascade)
   * 🔥 PERMANENT DELETE - Only for users deleted 30+ days ago
   */
  static async permanentlyDeleteUser(
    userId: string,
    adminId: string,
    context?: { ip?: string; userAgent?: string }
  ) {
    const userRepo = AppDataSource.getRepository(User);
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const projectRepo = AppDataSource.getRepository(Project);
    const taskRepo = AppDataSource.getRepository(Task);
    const agentRepo = AppDataSource.getRepository(Agent);
    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    const apiUsageLogRepo = AppDataSource.getRepository(ApiUsageLog);
    const quotaRepo = AppDataSource.getRepository(UserQuota);
    const subscriptionRepo = AppDataSource.getRepository(Subscription);

    try {
      const user = await userRepo.findOne({ where: { id: userId } });

      if (!user) {
        throw new Error(`User not found: ${userId}`);
      }

      if (!user.deletedAt) {
        throw new Error(`User is not deleted. Use deleteUser() for soft delete first.`);
      }

      const daysSinceDeletion = Math.floor((Date.now() - user.deletedAt.getTime()) / (1000 * 60 * 60 * 24));
      if (daysSinceDeletion < 30) {
        throw new Error(`User can only be permanently deleted after 30 days. ${30 - daysSinceDeletion} days remaining.`);
      }

      const userEmail = user.email;

      logger.info('🔥 PERMANENT deletion cascade starting', { userId, email: userEmail, adminId });

    // 1️⃣ Get all user's workspaces
    const workspaces = await workspaceRepo.find({
      where: { ownerId: userId },
    });
    const workspaceIds = workspaces.map(w => w.id);
    logger.info('Found workspaces to delete', { count: workspaces.length, workspaceIds });

    if (workspaceIds.length > 0) {
      // 2️⃣ Get all projects in these workspaces
      const projects = await projectRepo
        .createQueryBuilder('project')
        .where('project.workspaceId IN (:...workspaceIds)', { workspaceIds })
        .getMany();
      const projectIds = projects.map(p => p.id);
      logger.info('Found projects to delete', { count: projects.length, projectIds });

      if (projectIds.length > 0) {
        // 3️⃣ Get all tasks in these projects
        const tasks = await taskRepo
          .createQueryBuilder('task')
          .where('task.projectId IN (:...projectIds)', { projectIds })
          .getMany();
        const taskIds = tasks.map(t => t.id);
        logger.info('Found tasks to delete', { count: tasks.length, taskIds: taskIds.slice(0, 10) });

        if (taskIds.length > 0) {
          // 4️⃣ Delete all deliverables for these tasks
          const { In } = await import('typeorm');
          const deliverableResult = await deliverableRepo.delete({
            taskId: In(taskIds),
          });
          logger.info('Deleted deliverables', { count: deliverableResult.affected });
        }

        // 5️⃣ Delete all tasks
        const taskResult = await taskRepo
          .createQueryBuilder()
          .delete()
          .where('projectId IN (:...projectIds)', { projectIds })
          .execute();
        logger.info('Deleted tasks', { count: taskResult.affected });
      }

      // 6️⃣ Delete all projects
      const projectResult = await projectRepo
        .createQueryBuilder()
        .delete()
        .where('workspaceId IN (:...workspaceIds)', { workspaceIds })
        .execute();
      logger.info('Deleted projects', { count: projectResult.affected });

      // 7️⃣ Delete all agents in these workspaces
      const agentResult = await agentRepo
        .createQueryBuilder()
        .delete()
        .where('workspaceId IN (:...workspaceIds)', { workspaceIds })
        .execute();
      logger.info('Deleted agents', { count: agentResult.affected });

      // 8️⃣ Delete all workspaces
      const workspaceResult = await workspaceRepo
        .createQueryBuilder()
        .delete()
        .where('id IN (:...workspaceIds)', { workspaceIds })
        .execute();
      logger.info('Deleted workspaces', { count: workspaceResult.affected });
    }

    // 9️⃣ Delete API usage logs
    const apiLogResult = await apiUsageLogRepo
      .createQueryBuilder()
      .delete()
      .where('user_id = :userId', { userId })
      .execute();
    logger.info('Deleted API usage logs', { count: apiLogResult.affected });

    // 🔟 Delete user quotas
    const quotaResult = await quotaRepo
      .createQueryBuilder()
      .delete()
      .where('user_id = :userId', { userId })
      .execute();
    logger.info('Deleted user quotas', { count: quotaResult.affected });

    // 1️⃣1️⃣ Delete subscriptions
    const subscriptionResult = await subscriptionRepo
      .createQueryBuilder()
      .delete()
      .where('user_id = :userId', { userId })
      .execute();
    logger.info('Deleted subscriptions', { count: subscriptionResult.affected });

    // 1️⃣2️⃣ Finally, delete the user
    await userRepo.remove(user);

      logger.info('✅ User PERMANENTLY deleted (irreversible)', { userId, email: userEmail });

      // Log audit - CRITICAL ACTION
      await AdminAuditService.log({
        adminId,
        action: 'user_permanently_deleted',
        targetId: userId,
        targetType: 'user',
        targetName: userEmail,
        metadata: {
          daysSinceDeletion,
          workspacesDeleted: workspaceIds.length,
        },
        ip: context?.ip,
        userAgent: context?.userAgent,
        success: true,
      });

      return {
        success: true,
        message: `User ${userEmail} and all associated data permanently deleted`,
      };
    } catch (error) {
      // Log failed audit - CRITICAL FAILURE
      await AdminAuditService.log({
        adminId,
        action: 'user_permanently_deleted',
        targetId: userId,
        targetType: 'user',
        ip: context?.ip,
        userAgent: context?.userAgent,
        success: false,
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Restore a soft-deleted user
   * 🔄 RECOVERY - Restore user within 30-day grace period
   */
  static async restoreUser(
    userId: string,
    adminId: string,
    context?: { ip?: string; userAgent?: string }
  ) {
    const userRepo = AppDataSource.getRepository(User);

    try {
      const user = await userRepo.findOne({ where: { id: userId } });

      if (!user) {
        throw new Error(`User not found: ${userId}`);
      }

      if (!user.deletedAt) {
        throw new Error(`User is not deleted`);
      }

      const daysSinceDeletion = Math.floor((Date.now() - user.deletedAt.getTime()) / (1000 * 60 * 60 * 24));
      if (daysSinceDeletion >= 30) {
        throw new Error(`Recovery period expired. User will be permanently deleted.`);
      }

      const beforeState = {
        isActive: user.isActive,
        deletedAt: user.deletedAt,
      };

      logger.info('🔄 Restoring soft-deleted user', { userId, email: user.email, adminId });

      user.deletedAt = null;
      user.isActive = true;
      await userRepo.save(user);

      const afterState = {
        isActive: user.isActive,
        deletedAt: user.deletedAt,
      };

      // Log audit
      await AdminAuditService.log({
        adminId,
        action: 'user_restored',
        targetId: userId,
        targetType: 'user',
        targetName: user.email,
        before: beforeState,
        after: afterState,
        metadata: {
          daysSinceDeletion,
        },
        ip: context?.ip,
        userAgent: context?.userAgent,
        success: true,
      });

      logger.info('✅ User restored successfully', { userId, email: user.email });

      return {
        success: true,
        message: `User ${user.email} has been restored successfully`,
      };
    } catch (error) {
      // Log failed audit
      await AdminAuditService.log({
        adminId,
        action: 'user_restored',
        targetId: userId,
        targetType: 'user',
        ip: context?.ip,
        userAgent: context?.userAgent,
        success: false,
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Update user information
   */
  static async updateUser(userId: string, updates: UserUpdateData) {
    const userRepo = AppDataSource.getRepository(User);

    const user = await userRepo.findOne({ where: { id: userId } });

    if (!user) {
      throw new Error(`User not found: ${userId}`);
    }

    // Apply updates
    if (updates.email) user.email = updates.email;
    if (updates.fullName !== undefined) user.name = updates.fullName;
    if (updates.isActive !== undefined) user.isActive = updates.isActive;

    await userRepo.save(user);

    logger.info('User updated successfully', { userId, updates });

    return { success: true, message: 'User updated successfully', user };
  }

  /**
   * Delete a project (cascade delete all tasks)
   */
  static async deleteProject(projectId: string) {
    const projectRepo = AppDataSource.getRepository(Project);

    const project = await projectRepo.findOne({
      where: { id: projectId },
      relations: ['workspace'],
    });

    if (!project) {
      throw new Error(`Project not found: ${projectId}`);
    }

    // TypeORM cascade delete will handle tasks
    await projectRepo.remove(project);

    logger.info('Project deleted successfully', { projectId, name: project.name });

    return { success: true, message: 'Project deleted successfully' };
  }

  /**
   * Delete a task
   */
  static async deleteTask(taskId: string) {
    const taskRepo = AppDataSource.getRepository(Task);

    const task = await taskRepo.findOne({
      where: { id: taskId },
      relations: ['project'],
    });

    if (!task) {
      throw new Error(`Task not found: ${taskId}`);
    }

    await taskRepo.remove(task);

    logger.info('Task deleted successfully', { taskId, title: task.title });

    return { success: true, message: 'Task deleted successfully' };
  }

  /**
   * Update user subscription plan
   */
  static async updateUserPlan(userId: string, plan: 'FREE' | 'PRO' | 'TEAM') {
    const subscriptionRepo = AppDataSource.getRepository(Subscription);
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    // Find any subscription (active or not)
    let subscription = await subscriptionRepo.findOne({
      where: { user: { id: userId } },
      relations: ['user', 'workspace'],
    });

    if (!subscription) {
      // No subscription exists - create one
      // Get user's first workspace
      const workspace = await workspaceRepo.findOne({
        where: { owner: { id: userId } },
      });

      if (!workspace) {
        throw new Error('User has no workspace. Please create a workspace first.');
      }

      // Generate a fake Stripe customer ID for manual subscriptions
      const fakeStripeCustomerId = `manual_${userId.substring(0, 8)}_${Date.now()}`;

      subscription = subscriptionRepo.create({
        user: { id: userId } as User,
        workspace: { id: workspace.id } as Workspace,
        stripeCustomerId: fakeStripeCustomerId,
        stripeSubscriptionId: null,
        planTier: plan.toLowerCase() as 'free' | 'starter' | 'pro',
        status: 'active',
        stripePriceId: null,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year from now
        cancelAtPeriodEnd: false,
        canceledAt: null,
        trialEnd: null,
      });

      logger.info('Created new manual subscription for user', { userId, plan, stripeCustomerId: fakeStripeCustomerId });
    } else {
      // Update existing subscription
      subscription.planTier = plan.toLowerCase() as 'free' | 'starter' | 'pro';
      subscription.status = 'active'; // Ensure it's active after manual upgrade
      subscription.currentPeriodEnd = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // Extend 1 year
      logger.info('Updated existing subscription', { userId, plan });
    }

    await subscriptionRepo.save(subscription);

    // Note: UserQuota does not store limits, they are calculated dynamically based on plan tier
    logger.info('User plan updated successfully', { userId, plan, subscriptionId: subscription.id });

    return { success: true, message: 'User plan updated successfully' };
  }

  /**
   * Update user quota limits
   */
  static async updateUserQuota(userId: string, quotaUpdates: Partial<UserQuota>) {
    const quotaRepo = AppDataSource.getRepository(UserQuota);

    let quota = await quotaRepo.findOne({
      where: { user: { id: userId } },
    });

    if (!quota) {
      // Create new quota
      quota = quotaRepo.create({
        user: { id: userId } as User,
        ...quotaUpdates,
      });
    } else {
      // Update existing quota
      Object.assign(quota, quotaUpdates);
    }

    await quotaRepo.save(quota);

    logger.info('User quota updated', { userId, quotaUpdates });

    return { success: true, message: 'User quota updated successfully', quota };
  }

  /**
   * Update user active status (enable/disable account)
   */
  static async updateUserStatus(userId: string, isActive: boolean) {
    const userRepo = AppDataSource.getRepository(User);

    const user = await userRepo.findOne({ where: { id: userId } });

    if (!user) {
      throw new Error(`User not found: ${userId}`);
    }

    user.isActive = isActive;
    await userRepo.save(user);

    logger.info('User status updated', { userId, isActive });

    return {
      success: true,
      message: `User ${isActive ? 'activated' : 'deactivated'} successfully`,
    };
  }

  /**
   * Get UI designs for a user (through their workspaces)
   */
  static async getUserDesigns(userId: string) {
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const designRepo = AppDataSource.getRepository(UIDesign);

    // Get user's workspaces
    const workspaces = await workspaceRepo.find({
      where: { owner: { id: userId } },
      select: ['id'],
    });

    if (workspaces.length === 0) {
      return [];
    }

    const workspaceIds = workspaces.map(w => w.id);

    // Get all UI designs from user's workspaces
    const designs = await designRepo
      .createQueryBuilder('design')
      .leftJoinAndSelect('design.agent', 'agent')
      .leftJoinAndSelect('design.task', 'task')
      .leftJoinAndSelect('design.project', 'project')
      .leftJoinAndSelect('design.workspace', 'workspace')
      .where('design.workspaceId IN (:...workspaceIds)', { workspaceIds })
      .orderBy('design.createdAt', 'DESC')
      .getMany();

    return designs.map(design => ({
      id: design.id,
      screenName: design.screenName,
      screenType: design.screenType,
      style: design.style,
      deviceType: design.deviceType,
      darkMode: design.darkMode,
      content: design.content, // SVG content
      metadata: design.metadata,
      status: design.status,
      copyCount: design.copyCount,
      exportCount: design.exportCount,
      createdAt: design.createdAt,
      updatedAt: design.updatedAt,
      agent: design.agent ? {
        id: design.agent.id,
        name: design.agent.name,
        role: design.agent.role,
      } : null,
      task: design.task ? {
        id: design.task.id,
        title: design.task.title,
      } : null,
      project: design.project ? {
        id: design.project.id,
        name: design.project.name,
      } : null,
      workspace: design.workspace ? {
        id: design.workspace.id,
        name: design.workspace.name,
      } : null,
    }));
  }
}
