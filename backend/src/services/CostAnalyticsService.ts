import { AppDataSource } from '../config/database';
import { ApiUsageLog } from '../models/ApiUsageLog';
import { MoreThan } from 'typeorm';

/**
 * Cost Analytics Service
 * Tracks and analyzes all OpenAI API costs for SuperAdmin monitoring
 * - Task execution costs
 * - Chat message costs
 * - Background agent costs
 * - Per-workspace cost tracking
 * 
 * All costs are now persisted to database for accurate tracking
 */

// Reserved for future background agent cost tracking
interface BackgroundAgentCostData {
  workspaceId: string;
  agentId: string;
  agentType: string;
  tokensUsed: number;
  costUSD: number;
}

export class CostAnalyticsService {
  private static get apiUsageLogRepo() {
    return AppDataSource.getRepository(ApiUsageLog);
  }

  // DEPRECATED: Old tracking methods removed
  // Use CostTrackingService.logApiCall() instead

  /**
   * Get platform-wide cost summary (SuperAdmin) - FROM DATABASE
   */
  static async getPlatformCostSummary(days: number = 30) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    const costs = await this.apiUsageLogRepo.find({
      where: {
        createdAt: MoreThan(cutoff),
      },
      relations: ['workspace'],
      order: { createdAt: 'DESC' },
    });

    const byWorkspace = costs.reduce((acc, c) => {
      const wsId = c.workspace?.id || 'unknown';
      if (!acc[wsId]) {
        acc[wsId] = { count: 0, tokens: 0, cost: 0 };
      }
      acc[wsId].count++;
      acc[wsId].tokens += c.totalTokens || 0;
      acc[wsId].cost += parseFloat(c.totalCost?.toString() || '0');
      return acc;
    }, {} as Record<string, { count: number; tokens: number; cost: number }>);

    const byService = costs.reduce((acc, c) => {
      const serviceType = c.apiType || 'unknown';
      if (!acc[serviceType]) {
        acc[serviceType] = { count: 0, tokens: 0, cost: 0 };
      }
      acc[serviceType].count++;
      acc[serviceType].tokens += c.totalTokens || 0;
      acc[serviceType].cost += parseFloat(c.totalCost?.toString() || '0');
      return acc;
    }, {} as Record<string, { count: number; tokens: number; cost: number }>);

    const totalCost = costs.reduce((sum, c) => sum + parseFloat(c.totalCost?.toString() || '0'), 0);
    const totalTokens = costs.reduce((sum, c) => sum + (c.totalTokens || 0), 0);

    return {
      period: { days, start: cutoff, end: new Date() },
      totalCost,
      totalTokens,
      totalRequests: costs.length,
      byWorkspace,
      byService,
      backgroundAgentCosts: {
        totalCost: costs
          .filter(c => c.apiType === 'agent_chat')
          .reduce((sum, c) => sum + parseFloat(c.totalCost?.toString() || '0'), 0),
        totalTokens: costs
          .filter(c => c.apiType === 'agent_chat')
          .reduce((sum, c) => sum + (c.totalTokens || 0), 0),
        totalJobs: costs.filter(c => c.apiType === 'agent_chat').length,
        byAgentType: {}, // ApiUsageLog doesn't have agent type metadata yet
      },
    };
  }

  /**
   * Get background agent cost breakdown - FROM DATABASE
   */
  static async getBackgroundAgentCostBreakdown(days: number = 30) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    const costs = await this.apiUsageLogRepo.find({
      where: {
        apiType: 'agent_chat',
        createdAt: MoreThan(cutoff),
      },
      relations: ['agent', 'workspace'],
      order: { createdAt: 'DESC' },
    });

    const byAgentType = costs.reduce((acc, c) => {
      const agentType = c.agent?.role || 'unknown';
      if (!acc[agentType]) {
        acc[agentType] = {
          cost: 0,
          tokens: 0,
          count: 0,
          jobs: [],
        };
      }
      acc[agentType].cost += parseFloat(c.totalCost?.toString() || '0');
      acc[agentType].tokens += c.totalTokens || 0;
      acc[agentType].count += 1;
      acc[agentType].jobs.push({
        agentId: c.agent?.id,
        workspaceId: c.workspace?.id,
        tokensUsed: c.totalTokens,
        costUSD: parseFloat(c.totalCost?.toString() || '0'),
        timestamp: c.createdAt,
      });
      return acc;
    }, {} as Record<string, any>);

    return {
      period: { days, start: cutoff, end: new Date() },
      totalJobs: costs.length,
      totalCost: costs.reduce((sum, c) => sum + parseFloat(c.totalCost?.toString() || '0'), 0),
      totalTokens: costs.reduce((sum, c) => sum + (c.totalTokens || 0), 0),
      byAgentType,
    };
  }
}

