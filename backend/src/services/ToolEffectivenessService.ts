import { AppDataSource } from '../config/database';
import { ToolEffectivenessAnalytics } from '../models/ToolEffectivenessAnalytics';
import { logger } from '../config/logger';

/**
 * ToolEffectivenessService
 * Tracks which tools produce the best results for autonomous workflow optimization
 *
 * Used to:
 * - Learn which tools work best for specific task types
 * - Adjust quality predictions based on historical tool performance
 * - Recommend better tool selection for future tasks
 */
export class ToolEffectivenessService {
  /**
   * Record a tool execution result
   */
  static async recordExecution(params: {
    workspaceId: string;
    toolName: string;
    taskType: string;
    wasSuccessful: boolean;
    predictedQuality: number;
    actualQuality: number;
    executionTimeMs: number;
    cost: number;
    retryCount: number;
  }): Promise<void> {
    const {
      workspaceId,
      toolName,
      taskType,
      wasSuccessful,
      predictedQuality,
      actualQuality,
      executionTimeMs,
      cost,
      retryCount,
    } = params;

    const repo = AppDataSource.getRepository(ToolEffectivenessAnalytics);

    let analytics = await repo.findOne({
      where: { workspaceId, toolName },
    });

    if (!analytics) {
      analytics = repo.create({
        workspaceId,
        toolName,
        totalExecutions: 0,
        successfulExecutions: 0,
        failedExecutions: 0,
        avgQualityScore: 0,
        avgPredictedQuality: 0,
        predictionAccuracy: 0,
        avgCostPerExecution: 0,
        totalCost: 0,
        avgExecutionTimeMs: 0,
        minExecutionTimeMs: executionTimeMs,
        maxExecutionTimeMs: executionTimeMs,
        totalRetries: 0,
        avgRetriesPerExecution: 0,
        successRateByTaskType: {},
        qualityDistribution: { excellent: 0, good: 0, fair: 0, poor: 0 },
        dailyMetrics: [],
      });
    }

    // Update execution counts
    analytics.totalExecutions++;
    if (wasSuccessful) {
      analytics.successfulExecutions++;
    } else {
      analytics.failedExecutions++;
    }

    // Update quality scores (running average)
    analytics.avgQualityScore = (analytics.avgQualityScore * (analytics.totalExecutions - 1) + actualQuality) / analytics.totalExecutions;
    analytics.avgPredictedQuality = (analytics.avgPredictedQuality * (analytics.totalExecutions - 1) + predictedQuality) / analytics.totalExecutions;

    // Update prediction accuracy (based on error margin)
    const predictionError = Math.abs(predictedQuality - actualQuality);
    const wasAccurate = predictionError <= 15; // Within 15 points
    const previousAccurate = (analytics.predictionAccuracy / 100) * (analytics.totalExecutions - 1);
    analytics.predictionAccuracy = ((previousAccurate + (wasAccurate ? 1 : 0)) / analytics.totalExecutions) * 100;

    // Update cost metrics
    analytics.totalCost = Number(analytics.totalCost) + cost;
    analytics.avgCostPerExecution = analytics.totalCost / analytics.totalExecutions;

    // Update time metrics
    analytics.avgExecutionTimeMs = Math.round(
      (analytics.avgExecutionTimeMs * (analytics.totalExecutions - 1) + executionTimeMs) / analytics.totalExecutions
    );
    analytics.minExecutionTimeMs = Math.min(analytics.minExecutionTimeMs || executionTimeMs, executionTimeMs);
    analytics.maxExecutionTimeMs = Math.max(analytics.maxExecutionTimeMs || 0, executionTimeMs);

    // Update retry metrics
    analytics.totalRetries += retryCount;
    analytics.avgRetriesPerExecution = analytics.totalRetries / analytics.totalExecutions;

    // Update success rate by task type
    if (!analytics.successRateByTaskType[taskType]) {
      analytics.successRateByTaskType[taskType] = { total: 0, successful: 0, rate: 0 };
    }
    analytics.successRateByTaskType[taskType].total++;
    if (wasSuccessful) {
      analytics.successRateByTaskType[taskType].successful++;
    }
    analytics.successRateByTaskType[taskType].rate =
      (analytics.successRateByTaskType[taskType].successful / analytics.successRateByTaskType[taskType].total) * 100;

    // Update quality distribution
    if (actualQuality >= 90) {
      analytics.qualityDistribution.excellent++;
    } else if (actualQuality >= 70) {
      analytics.qualityDistribution.good++;
    } else if (actualQuality >= 50) {
      analytics.qualityDistribution.fair++;
    } else {
      analytics.qualityDistribution.poor++;
    }

    // Update daily metrics (keep last 30 days)
    const today = new Date().toISOString().split('T')[0];
    let todayMetrics = analytics.dailyMetrics.find(m => m.date === today);

    if (!todayMetrics) {
      todayMetrics = {
        date: today,
        executions: 0,
        successRate: 0,
        avgQuality: 0,
        totalCost: 0,
      };
      analytics.dailyMetrics.push(todayMetrics);
    }

    todayMetrics.executions++;
    todayMetrics.totalCost += cost;
    todayMetrics.avgQuality = (todayMetrics.avgQuality * (todayMetrics.executions - 1) + actualQuality) / todayMetrics.executions;
    const dailySuccesses = todayMetrics.successRate / 100 * (todayMetrics.executions - 1);
    todayMetrics.successRate = ((dailySuccesses + (wasSuccessful ? 1 : 0)) / todayMetrics.executions) * 100;

    // Trim to last 30 days
    if (analytics.dailyMetrics.length > 30) {
      analytics.dailyMetrics = analytics.dailyMetrics.slice(-30);
    }

    await repo.save(analytics);

    logger.debug('📊 Tool effectiveness recorded', {
      workspaceId,
      toolName,
      taskType,
      wasSuccessful,
      actualQuality,
      totalExecutions: analytics.totalExecutions,
      successRate: (analytics.successfulExecutions / analytics.totalExecutions) * 100,
    });
  }

  /**
   * Get analytics for a specific tool
   */
  static async getToolAnalytics(workspaceId: string, toolName: string): Promise<ToolEffectivenessAnalytics | null> {
    const repo = AppDataSource.getRepository(ToolEffectivenessAnalytics);
    return repo.findOne({ where: { workspaceId, toolName } });
  }

  /**
   * Get all tool analytics for a workspace
   */
  static async getAllToolAnalytics(workspaceId: string): Promise<ToolEffectivenessAnalytics[]> {
    const repo = AppDataSource.getRepository(ToolEffectivenessAnalytics);
    return repo.find({
      where: { workspaceId },
      order: { totalExecutions: 'DESC' },
    });
  }

  /**
   * Get best performing tools for a task type
   */
  static async getBestToolsForTaskType(workspaceId: string, taskType: string, limit: number = 5): Promise<Array<{
    toolName: string;
    successRate: number;
    avgQuality: number;
    totalExecutions: number;
  }>> {
    const allAnalytics = await this.getAllToolAnalytics(workspaceId);

    return allAnalytics
      .filter(a => a.successRateByTaskType[taskType]?.total >= 3) // Minimum 3 executions
      .map(a => ({
        toolName: a.toolName,
        successRate: a.successRateByTaskType[taskType]?.rate || 0,
        avgQuality: a.avgQualityScore,
        totalExecutions: a.successRateByTaskType[taskType]?.total || 0,
      }))
      .sort((a, b) => b.successRate - a.successRate || b.avgQuality - a.avgQuality)
      .slice(0, limit);
  }

  /**
   * Get recommended quality threshold adjustment for a tool
   * Based on historical prediction accuracy
   */
  static async getQualityThresholdAdjustment(workspaceId: string, toolName: string): Promise<number> {
    const analytics = await this.getToolAnalytics(workspaceId, toolName);

    if (!analytics || analytics.totalExecutions < 5) {
      return 0; // Not enough data
    }

    // If predictions are consistently higher than actuals, lower threshold
    const predictionBias = analytics.avgPredictedQuality - analytics.avgQualityScore;

    // Adjust threshold based on bias (max +/- 10 points)
    return Math.max(-10, Math.min(10, Math.round(predictionBias * 0.5)));
  }

  /**
   * Get tool performance summary for dashboard
   */
  static async getPerformanceSummary(workspaceId: string): Promise<{
    totalTools: number;
    totalExecutions: number;
    overallSuccessRate: number;
    avgQualityScore: number;
    topPerformers: Array<{ toolName: string; successRate: number; avgQuality: number }>;
    needsImprovement: Array<{ toolName: string; successRate: number; avgQuality: number }>;
  }> {
    const allAnalytics = await this.getAllToolAnalytics(workspaceId);

    if (allAnalytics.length === 0) {
      return {
        totalTools: 0,
        totalExecutions: 0,
        overallSuccessRate: 0,
        avgQualityScore: 0,
        topPerformers: [],
        needsImprovement: [],
      };
    }

    const totalExecutions = allAnalytics.reduce((sum, a) => sum + a.totalExecutions, 0);
    const totalSuccesses = allAnalytics.reduce((sum, a) => sum + a.successfulExecutions, 0);
    const weightedQuality = allAnalytics.reduce((sum, a) => sum + a.avgQualityScore * a.totalExecutions, 0);

    const toolsWithEnoughData = allAnalytics.filter(a => a.totalExecutions >= 3);

    return {
      totalTools: allAnalytics.length,
      totalExecutions,
      overallSuccessRate: totalExecutions > 0 ? (totalSuccesses / totalExecutions) * 100 : 0,
      avgQualityScore: totalExecutions > 0 ? weightedQuality / totalExecutions : 0,
      topPerformers: toolsWithEnoughData
        .filter(a => (a.successfulExecutions / a.totalExecutions) >= 0.8 && a.avgQualityScore >= 70)
        .slice(0, 5)
        .map(a => ({
          toolName: a.toolName,
          successRate: (a.successfulExecutions / a.totalExecutions) * 100,
          avgQuality: a.avgQualityScore,
        })),
      needsImprovement: toolsWithEnoughData
        .filter(a => (a.successfulExecutions / a.totalExecutions) < 0.5 || a.avgQualityScore < 50)
        .slice(0, 5)
        .map(a => ({
          toolName: a.toolName,
          successRate: (a.successfulExecutions / a.totalExecutions) * 100,
          avgQuality: a.avgQualityScore,
        })),
    };
  }
}
