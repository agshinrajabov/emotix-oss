import { AppDataSource } from '../config/database';
import { Task } from '../models/Task';
import { Agent as AgentModel } from '../models/Agent';
import { AgentAction } from '../models/AgentAction';
import { ResearchSource } from '../models/ResearchSource';
import { Project } from '../models/Project';
import { CreditTransaction } from '../models/CreditTransaction';
import { Deliverable } from '../models/Deliverable';
import { logger } from '../config/logger';
import { Between, In } from 'typeorm';

/**
 * Analytics Service
 * Provides real data aggregation and metrics calculation
 * NO MOCK DATA - All metrics are calculated from actual database records
 */
export class AnalyticsService {
  /**
   * Get comprehensive workspace or project analytics
   */
  static async getWorkspaceAnalytics(
    workspaceId: string,
    dateRange?: { startDate: Date; endDate: Date },
    projectId?: string
  ): Promise<{
    overview: WorkspaceOverview;
    taskMetrics: TaskMetrics;
    agentMetrics: AgentMetrics[];
    costMetrics: CostMetrics;
    qualityMetrics: QualityMetrics;
    timelineData: TimelineData[];
    researchMetrics: ResearchMetrics;
  }> {
    logger.info('Calculating analytics', { workspaceId, projectId, dateRange });

    const [
      overview,
      taskMetrics,
      agentMetrics,
      costMetrics,
      qualityMetrics,
      timelineData,
      researchMetrics,
    ] = await Promise.all([
      this.getOverview(workspaceId, projectId),
      this.getTaskMetrics(workspaceId, dateRange, projectId),
      this.getAgentMetrics(workspaceId, dateRange, projectId),
      this.getCostMetrics(workspaceId, dateRange, projectId),
      this.getQualityMetrics(workspaceId, dateRange, projectId),
      this.getTimelineData(workspaceId, dateRange, projectId),
      this.getResearchMetrics(workspaceId, dateRange, projectId),
    ]);

    logger.info('Analytics calculated', {
      workspaceId,
      projectId,
      totalTasks: taskMetrics.totalTasks,
    });

    return {
      overview,
      taskMetrics,
      agentMetrics,
      costMetrics,
      qualityMetrics,
      timelineData,
      researchMetrics,
    };
  }

  /**
   * Overview (high-level stats)
   */
  private static async getOverview(workspaceId: string, projectId?: string): Promise<WorkspaceOverview> {
    const agentRepo = AppDataSource.getRepository(AgentModel);
    const projectRepo = AppDataSource.getRepository(Project);
    const taskRepo = AppDataSource.getRepository(Task);

    const taskFilter = projectId ? { project: { id: projectId } } : { project: { workspace: { id: workspaceId } } };

    const [totalAgents, totalProjects, totalTasks, activeTasks] = await Promise.all([
      agentRepo.count({ where: { workspace: { id: workspaceId } } }), // Agents are workspace-level
      projectId ? Promise.resolve(1) : projectRepo.count({ where: { workspace: { id: workspaceId } } }),
      taskRepo.count({ where: taskFilter }),
      taskRepo.count({
        where: {
          ...taskFilter,
          status: 'in_progress',
        } as any,
      }),
    ]);

    return {
      totalAgents,
      totalProjects,
      totalTasks,
      activeTasks,
    };
  }

  /**
   * Task metrics (completion rates, status breakdown)
   */
  private static async getTaskMetrics(
    workspaceId: string,
    dateRange?: { startDate: Date; endDate: Date },
    projectId?: string
  ): Promise<TaskMetrics> {
    const taskRepo = AppDataSource.getRepository(Task);

    const whereClause: any = projectId 
      ? { project: { id: projectId } }
      : { project: { workspace: { id: workspaceId } } };

    if (dateRange) {
      whereClause.createdAt = Between(dateRange.startDate, dateRange.endDate);
    }

    // Get all tasks
    const allTasks = await taskRepo.find({ where: whereClause });

    // Calculate metrics
    const totalTasks = allTasks.length;
    const completedTasks = allTasks.filter((t) => t.status === 'completed').length;
    const inProgressTasks = allTasks.filter((t) => t.status === 'in_progress').length;
    const pendingTasks = allTasks.filter((t) => t.status === 'pending').length;
    const blockedTasks = allTasks.filter((t) => t.status === 'blocked').length;
    const pendingApprovalTasks = allTasks.filter((t) => t.status === 'pending_approval').length;

    const completionRate = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

    // Calculate average completion time (for completed tasks)
    const completedTasksWithTime = allTasks.filter(
      (t) => t.status === 'completed' && t.completedAt && t.createdAt
    );
    
    const avgCompletionTime =
      completedTasksWithTime.length > 0
        ? completedTasksWithTime.reduce((sum, task) => {
            const completedAt = task.completedAt instanceof Date ? task.completedAt : new Date(task.completedAt!);
            const createdAt = task.createdAt instanceof Date ? task.createdAt : new Date(task.createdAt);
            const duration = completedAt.getTime() - createdAt.getTime();
            return sum + duration;
          }, 0) / completedTasksWithTime.length
        : 0;

    // Status breakdown
    const statusBreakdown = {
      completed: completedTasks,
      in_progress: inProgressTasks,
      pending: pendingTasks,
      blocked: blockedTasks,
      pending_approval: pendingApprovalTasks,
    };

    // Priority breakdown
    const priorityBreakdown = {
      urgent: allTasks.filter((t) => t.priority === 'urgent').length,
      high: allTasks.filter((t) => t.priority === 'high').length,
      medium: allTasks.filter((t) => t.priority === 'medium').length,
      low: allTasks.filter((t) => t.priority === 'low').length,
    };

    return {
      totalTasks,
      completedTasks,
      inProgressTasks,
      pendingTasks,
      blockedTasks,
      pendingApprovalTasks,
      completionRate: Math.round(completionRate * 10) / 10,
      avgCompletionTimeMs: Math.round(avgCompletionTime),
      avgCompletionTimeHours: Math.round((avgCompletionTime / (1000 * 60 * 60)) * 10) / 10,
      statusBreakdown,
      priorityBreakdown,
    };
  }

  /**
   * Agent performance metrics
   */
  private static async getAgentMetrics(
    workspaceId: string,
    dateRange?: { startDate: Date; endDate: Date },
    projectId?: string
  ): Promise<AgentMetrics[]> {
    const agentRepo = AppDataSource.getRepository(AgentModel);
    const taskRepo = AppDataSource.getRepository(Task);
    const transactionRepo = AppDataSource.getRepository(CreditTransaction);

    // If projectId is provided, pre-fetch task IDs for efficient filtering
    let projectTaskIds: string[] = [];
    if (projectId) {
      const tasks = await taskRepo.find({
        where: { project: { id: projectId } },
        select: ['id']
      });
      projectTaskIds = tasks.map(t => t.id);
      if (projectTaskIds.length === 0) return [];
    }

    const agents = await agentRepo.find({
      where: { workspace: { id: workspaceId } },
    });

    const agentMetricsPromises = agents.map(async (agent: AgentModel) => {
      const whereClause: any = {
        assignedTo: { id: agent.id },
      };

      if (projectId) {
        whereClause.project = { id: projectId };
      }

      if (dateRange) {
        whereClause.createdAt = Between(dateRange.startDate, dateRange.endDate);
      }

      // Get agent's tasks
      const agentTasks = await taskRepo.find({ where: whereClause });
      const completedTasks = agentTasks.filter((t: Task) => t.status === 'completed');
      const totalTasks = agentTasks.length;

      // Skip agents with no tasks in this project if projectId is provided
      if (projectId && totalTasks === 0) return null;

      // Calculate success rate
      const successRate = totalTasks > 0 ? (completedTasks.length / totalTasks) * 100 : 0;

      // Calculate avg time
      const completedTasksWithTime = completedTasks.filter((t: Task) => t.createdAt && t.updatedAt);
      let avgDurationMs = 0;
      if (completedTasksWithTime.length > 0) {
        const totalDuration = completedTasksWithTime.reduce((sum: number, task: Task) => {
          const created = new Date(task.createdAt).getTime();
          const updated = new Date(task.updatedAt).getTime();
          return sum + (updated - created);
        }, 0);
        avgDurationMs = totalDuration / completedTasksWithTime.length;
      }

      // Get credit usage
      const txWhereClause: any = {
        agentId: agent.id,
        type: 'usage',
      };
      
      if (projectId) {
        txWhereClause.taskId = In(projectTaskIds);
      }
      
      if (dateRange) txWhereClause.createdAt = Between(dateRange.startDate, dateRange.endDate);

      const transactions = await transactionRepo.find({ where: txWhereClause });
      const totalCreditsUsed = transactions.reduce((sum: number, tx: CreditTransaction) => sum + Math.abs(Number(tx.amount)), 0);
      const totalTokens = transactions.reduce((sum: number, tx: any) => sum + (tx.metadata?.tokensUsed || 0), 0);

      const avgHours = avgDurationMs / (1000 * 60 * 60);
      const efficiency = completedTasks.length > 0 && avgHours > 0 ? (completedTasks.length / avgHours) * 10 : 0;

      return {
        agentId: agent.id,
        agentName: agent.name,
        role: agent.role,
        seniorityLevel: agent.seniorityLevel,
        tasksAssigned: totalTasks,
        tasksCompleted: completedTasks.length,
        successRate: Math.round(successRate * 10) / 10,
        avgCompletionTimeMs: Math.round(avgDurationMs),
        avgCompletionTimeHours: Math.round((avgDurationMs / (1000 * 60 * 60)) * 10) / 10,
        totalTokensUsed: totalTokens,
        totalCost: Math.round(totalCreditsUsed * 100) / 100,
        efficiencyScore: Math.round(efficiency * 10) / 10,
      } as AgentMetrics;
    });

    const agentMetrics = (await Promise.all(agentMetricsPromises))
      .filter((m: AgentMetrics | null): m is AgentMetrics => m !== null)
      .sort((a: AgentMetrics, b: AgentMetrics) => b.tasksCompleted - a.tasksCompleted);

    return agentMetrics;
  }

  /**
   * Cost metrics
   */
  private static async getCostMetrics(
    workspaceId: string,
    dateRange?: { startDate: Date; endDate: Date },
    projectId?: string
  ): Promise<CostMetrics> {
    const actionRepo = AppDataSource.getRepository(AgentAction);
    const transactionRepo = AppDataSource.getRepository(CreditTransaction);

    const txWhereClause: any = {
      workspaceId,
      type: 'usage',
    };
    
    if (dateRange) txWhereClause.createdAt = Between(dateRange.startDate, dateRange.endDate);

    // If projectId is provided, we MUST filter by tasks because CreditTransaction 
    // doesn't have a projectId column directly.
    if (projectId) {
      const taskRepo = AppDataSource.getRepository(Task);
      const tasks = await taskRepo.find({
        where: { project: { id: projectId } },
        select: ['id']
      });
      
      const taskIds = tasks.map(t => t.id);
      if (taskIds.length === 0) {
        return {
          totalTokens: 0,
          totalCost: 0,
          avgCostPerTask: 0,
          avgTokensPerTask: 0,
          modelBreakdown: {},
          totalActions: 0,
        };
      }
      txWhereClause.taskId = In(taskIds);
    }

    const transactions = await transactionRepo.find({ where: txWhereClause });
    const totalCreditsUsed = transactions.reduce((sum, tx) => sum + Math.abs(Number(tx.amount)), 0);
    const totalTokens = transactions.reduce((sum, tx) => sum + ((tx.metadata as any)?.tokensUsed || 0), 0);

    const modelBreakdown: Record<string, { tokens: number; cost: number; count: number }> = {};
    transactions.forEach((tx) => {
      const model = (tx.metadata as any)?.model || 'unknown';
      const tokensUsed = (tx.metadata as any)?.tokensUsed || 0;
      const cost = Math.abs(Number(tx.amount));
      if (!modelBreakdown[model]) modelBreakdown[model] = { tokens: 0, cost: 0, count: 0 };
      modelBreakdown[model].tokens += tokensUsed;
      modelBreakdown[model].cost += cost;
      modelBreakdown[model].count += 1;
    });

    const actionWhereClause: any = projectId ? { project: { id: projectId } } : { workspace: { id: workspaceId } };
    if (dateRange) actionWhereClause.createdAt = Between(dateRange.startDate, dateRange.endDate);

    const actions = await actionRepo.find({ where: actionWhereClause });
    const totalActions = actions.length;

    let finalTotalCost = totalCreditsUsed;
    let finalTotalTokens = totalTokens;
    if (totalCreditsUsed === 0 && actions.length > 0) {
      finalTotalCost = actions.reduce((sum, a) => sum + (a.cost || 0), 0);
      finalTotalTokens = actions.reduce((sum, a) => sum + (a.tokensUsed || 0), 0);
      actions.forEach((action) => {
        const model = (action.outputData as any)?.model || 'unknown';
        if (!modelBreakdown[model]) modelBreakdown[model] = { tokens: 0, cost: 0, count: 0 };
        modelBreakdown[model].tokens += action.tokensUsed || 0;
        modelBreakdown[model].cost += action.cost || 0;
        modelBreakdown[model].count += 1;
      });
    }

    const transactionCount = transactions.length || totalActions;
    const avgCostPerTask = transactionCount > 0 ? finalTotalCost / transactionCount : 0;
    const avgTokensPerTask = transactionCount > 0 ? finalTotalTokens / transactionCount : 0;

    return {
      totalTokens: Math.round(finalTotalTokens),
      totalCost: Math.round(finalTotalCost * 100) / 100,
      avgCostPerTask: Math.round(avgCostPerTask * 100) / 100,
      avgTokensPerTask: Math.round(avgTokensPerTask),
      modelBreakdown,
      totalActions: transactionCount,
    };
  }

  /**
   * Quality metrics
   */
  private static async getQualityMetrics(
    workspaceId: string,
    dateRange?: { startDate: Date; endDate: Date },
    projectId?: string
  ): Promise<QualityMetrics> {
    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    const taskRepo = AppDataSource.getRepository(Task);

    const taskWhereClause: any = projectId ? { project: { id: projectId } } : { project: { workspace: { id: workspaceId } } };
    if (dateRange) taskWhereClause.createdAt = Between(dateRange.startDate, dateRange.endDate);

    const tasks = await taskRepo.find({ where: taskWhereClause, select: ['id'] });
    if (tasks.length === 0) return { avgQualityScore: 0, totalEvaluated: 0, qualityLevels: { excellent: 0, acceptable: 0, poor: 0 }, excellentRate: 0 };

    const taskIds = tasks.map(t => t.id);
    const deliverables = await deliverableRepo.createQueryBuilder('d').where('d.taskId IN (:...taskIds)', { taskIds }).andWhere('d.qualityScore IS NOT NULL').getMany();

    const qualityScores: number[] = [];
    const qualityLevels = { excellent: 0, acceptable: 0, poor: 0 };
    deliverables.forEach((d) => {
      if (d.qualityScore !== null) {
        qualityScores.push(d.qualityScore);
        if (d.qualityLevel === 'excellent' || d.qualityLevel === 'good') qualityLevels.excellent++;
        else if (d.qualityLevel === 'fair') qualityLevels.acceptable++;
        else if (d.qualityLevel === 'poor') qualityLevels.poor++;
      }
    });

    const avgQualityScore = qualityScores.length > 0 ? qualityScores.reduce((sum, score) => sum + score, 0) / qualityScores.length : 0;
    const totalEvaluated = qualityScores.length;
    const excellentRate = totalEvaluated > 0 ? (qualityLevels.excellent / totalEvaluated) * 100 : 0;

    return {
      avgQualityScore: Math.round(avgQualityScore * 100) / 100,
      totalEvaluated,
      qualityLevels,
      excellentRate: Math.round(excellentRate * 10) / 10,
    };
  }

  /**
   * Timeline data
   */
  private static async getTimelineData(
    workspaceId: string,
    dateRange?: { startDate: Date; endDate: Date },
    projectId?: string
  ): Promise<TimelineData[]> {
    const taskRepo = AppDataSource.getRepository(Task);
    const whereClause: any = projectId ? { project: { id: projectId } } : { project: { workspace: { id: workspaceId } } };

    const endDate = dateRange?.endDate || new Date();
    const startDate = dateRange?.startDate || new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    whereClause.createdAt = Between(startDate, endDate);

    const tasks = await taskRepo.find({ where: whereClause });
    
    // Create a map of all dates in the range with initial zero values
    const timelineMap = new Map<string, TimelineData>();
    const currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      const dateStr = currentDate.toISOString().split('T')[0];
      timelineMap.set(dateStr, { date: dateStr, tasksCreated: 0, tasksCompleted: 0, tasksInProgress: 0 });
      currentDate.setDate(currentDate.getDate() + 1);
    }

    // Populate with actual task data  
    tasks.forEach((task) => {
      const date = task.createdAt.toISOString().split('T')[0];
      if (timelineMap.has(date)) {
        const data = timelineMap.get(date)!;
        data.tasksCreated++;
        if (task.status === 'completed') data.tasksCompleted++;
        else if (task.status === 'in_progress') data.tasksInProgress++;
      }
    });

    return Array.from(timelineMap.values()).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }

  /**
   * Research metrics
   */
  private static async getResearchMetrics(
    workspaceId: string,
    dateRange?: { startDate: Date; endDate: Date },
    projectId?: string
  ): Promise<ResearchMetrics> {
    const sourceRepo = AppDataSource.getRepository(ResearchSource);
    const whereClause: any = projectId ? { project: { id: projectId } } : { workspace: { id: workspaceId } };
    if (dateRange) whereClause.accessedAt = Between(dateRange.startDate, dateRange.endDate);

    const sources = await sourceRepo.find({ where: whereClause });
    const totalSources = sources.length;
    const uniqueDomains = new Set(sources.map((s) => s.metadata?.domain || 'unknown')).size;
    const sourceTypeBreakdown: Record<string, number> = {};
    sources.forEach((s) => { sourceTypeBreakdown[s.sourceType || 'unknown'] = (sourceTypeBreakdown[s.sourceType || 'unknown'] || 0) + 1; });

    const domainCounts = new Map<string, number>();
    sources.forEach((s) => { const domain = s.metadata?.domain || 'unknown'; domainCounts.set(domain, (domainCounts.get(domain) || 0) + 1); });

    const topDomains = Array.from(domainCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([domain, count]) => ({ domain, count }));

    return { totalSources, uniqueDomains, sourceTypeBreakdown, topDomains };
  }
}

export interface WorkspaceOverview {
  totalAgents: number;
  totalProjects: number;
  totalTasks: number;
  activeTasks: number;
}

export interface TaskMetrics {
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  pendingTasks: number;
  blockedTasks: number;
  pendingApprovalTasks: number;
  completionRate: number;
  avgCompletionTimeMs: number;
  avgCompletionTimeHours: number;
  statusBreakdown: {
    completed: number;
    in_progress: number;
    pending: number;
    blocked: number;
    pending_approval: number;
  };
  priorityBreakdown: {
    urgent: number;
    high: number;
    medium: number;
    low: number;
  };
}

export interface AgentMetrics {
  agentId: string;
  agentName: string;
  role: string;
  seniorityLevel: string;
  tasksAssigned: number;
  tasksCompleted: number;
  successRate: number;
  avgCompletionTimeMs: number;
  avgCompletionTimeHours: number;
  totalTokensUsed: number;
  totalCost: number;
  efficiencyScore: number;
}

export interface CostMetrics {
  totalTokens: number;
  totalCost: number;
  avgCostPerTask: number;
  avgTokensPerTask: number;
  modelBreakdown: Record<string, { tokens: number; cost: number; count: number }>;
  totalActions: number;
}

export interface QualityMetrics {
  avgQualityScore: number;
  totalEvaluated: number;
  qualityLevels: {
    excellent: number;
    acceptable: number;
    poor: number;
  };
  excellentRate: number;
}

export interface TimelineData {
  date: string;
  tasksCreated: number;
  tasksCompleted: number;
  tasksInProgress: number;
}

export interface ResearchMetrics {
  totalSources: number;
  uniqueDomains: number;
  sourceTypeBreakdown: Record<string, number>;
  topDomains: Array<{ domain: string; count: number }>;
}


