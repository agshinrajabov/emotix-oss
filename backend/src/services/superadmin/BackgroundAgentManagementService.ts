/**
 * Background Agent Management Service
 * 
 * Handles background agent monitoring and control for SuperAdmin
 */

import { AppDataSource } from '../../config/database';
import { Workspace } from '../../models/Workspace';
import { logger } from '../../config/logger';
import { ErrorFormatter } from '../../utils/errorHandling';

export class BackgroundAgentManagementService {
  /**
   * Get all background agents with their stats
   */
  static async getAllBackgroundAgents(): Promise<{
    data: Array<{
      id: string;
      workspaceId: string;
      workspaceName: string;
      type: string;
      name: string;
      status: string;
      schedule: string;
      stats: unknown;
      lastJobResult: unknown;
      totalRuns: number;
      totalCost: number;
      createdAt: Date;
      updatedAt: Date;
    }>;
  }> {
    try {
      const { BackgroundAgent } = await import('../../models/BackgroundAgent');
      const { ApiUsageLog } = await import('../../models/ApiUsageLog');
      const bgAgentRepo = AppDataSource.getRepository(BackgroundAgent);
      const workspaceRepo = AppDataSource.getRepository(Workspace);
      const apiUsageLogRepo = AppDataSource.getRepository(ApiUsageLog);

      const agents = await bgAgentRepo.find({
        relations: ['workspace'],
      });

      const agentsWithStats = await Promise.all(
        agents.map(async (agent) => {
          const workspace = await workspaceRepo.findOne({ 
            where: { id: agent.workspaceId } 
          });

          // Get cost entries for this agent from ApiUsageLog (agent_chat type)
          const costs = await apiUsageLogRepo
            .createQueryBuilder('log')
            .where('log.apiType = :apiType', { apiType: 'agent_chat' })
            .andWhere('log.agent_id = :agentId', { agentId: agent.id })
            .getMany();

          const totalCost = costs.reduce((sum, c) => sum + parseFloat(c.totalCost.toString()), 0);
          const totalRuns = costs.length;

          return {
            id: agent.id,
            workspaceId: agent.workspaceId,
            workspaceName: workspace?.name || 'Unknown',
            type: agent.type,
            name: agent.name,
            status: agent.status,
            schedule: agent.schedule,
            stats: agent.stats,
            lastJobResult: agent.lastJobResult,
            totalRuns,
            totalCost,
            createdAt: agent.createdAt,
            updatedAt: agent.updatedAt,
          };
        })
      );

      return { data: agentsWithStats };
    } catch (error: unknown) {
      logger.error('Get background agents error', ErrorFormatter.toLogFormat(error));
      throw error;
    }
  }

  /**
   * Get background agent job history
   */
  static async getBackgroundAgentJobs(limit: number = 50): Promise<{
    data: Array<{
      id: string;
      agentId: string;
      agentType: string;
      workspaceId: string;
      model: string;
      tokensUsed: number;
      cost: number;
      timestamp: Date;
      status: string;
    }>;
  }> {
    try {
      const { ApiUsageLog } = await import('../../models/ApiUsageLog');
      const apiUsageLogRepo = AppDataSource.getRepository(ApiUsageLog);

      // Get recent background agent jobs from ApiUsageLog (agent_chat type)
      const jobs = await apiUsageLogRepo.find({
        where: {
          apiType: 'agent_chat',
        },
        relations: ['agent', 'workspace'],
        order: {
          createdAt: 'DESC',
        },
        take: limit,
      });

      const jobHistory = jobs.map((job) => ({
        id: job.id,
        agentId: job.agent?.id || 'unknown',
        agentType: job.agent?.role || 'Unknown',
        workspaceId: job.workspace?.id || 'unknown',
        model: job.model,
        tokensUsed: job.totalTokens,
        cost: parseFloat(job.totalCost.toString()),
        timestamp: job.createdAt,
        status: job.status || 'completed',
      }));

      return { data: jobHistory };
    } catch (error: unknown) {
      logger.error('Get background agent jobs error', ErrorFormatter.toLogFormat(error));
      throw error;
    }
  }

  /**
   * Manually trigger a background agent
   */
  static async triggerBackgroundAgent(agentId: string): Promise<{
    success: boolean;
    message: string;
    agentId: string;
  }> {
    try {
      const { BackgroundAgentService } = await import('../BackgroundAgentService');
      
      // Trigger the agent manually
      await BackgroundAgentService.executeAgent(agentId);

      logger.info('Background agent manually triggered', { agentId });

      return {
        success: true,
        message: 'Background agent triggered successfully',
        agentId,
      };
    } catch (error: unknown) {
      logger.error('Trigger background agent error', {
        ...ErrorFormatter.toLogFormat(error),
        agentId,
      });
      throw error;
    }
  }
}

