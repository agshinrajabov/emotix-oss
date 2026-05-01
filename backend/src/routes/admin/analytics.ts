/**
 * Admin Analytics API
 * 
 * Provides comprehensive analytics data for admin dashboard
 */

import express from 'express';
import { authenticate } from '../../middleware/auth';
import { CostTracker } from '../../framework/costOptimization/CostTracker';
import { CostOptimizationEngine } from '../../framework/costOptimization/CostOptimizationEngine';
import { PerformanceAnalytics } from '../../framework/analytics/PerformanceAnalytics';
import { ErrorRecoverySystem } from '../../framework/errorRecovery/ErrorRecoverySystem';
import { LearningEngine } from '../../framework/learning/LearningEngine';
import { ModelRegistry } from '../../framework/aiOrchestra/ModelRegistry';
import { logger } from '../../config/logger';

const router = express.Router();

/**
 * GET /api/admin/analytics/cost/:workspaceId
 * Get comprehensive cost analytics for workspace
 */
router.get('/cost/:workspaceId', authenticate, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const { days = 30 } = req.query;
    
    // Date range
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - Number(days));
    
    // Get cost summary
    const summary = CostTracker.getCostSummary(workspaceId, startDate, endDate);
    
    // Get budget info
    const currentSpend = CostTracker.getCurrentMonthSpend(workspaceId);
    const remainingBudget = CostTracker.getRemainingBudget(workspaceId);
    
    // Calculate days until reset (assume monthly reset on 1st)
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const daysUntilReset = Math.ceil((nextMonth.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    
    // Get optimization ROI
    const roi = CostOptimizationEngine.calculateOptimizationROI(workspaceId);
    
    // Get optimization score
    const optimizationScore = CostOptimizationEngine.getOptimizationScore(workspaceId);
    
    const response = {
      workspace: {
        id: workspaceId,
        currentSpend,
        remainingBudget: remainingBudget === Infinity ? null : remainingBudget,
        percentUsed: remainingBudget === Infinity ? 0 : (currentSpend / (currentSpend + remainingBudget)) * 100,
        daysUntilReset,
      },
      summary: {
        totalCost: summary.total,
        baselineCost: summary.comparisonToBaseline.baselineCost,
        savingsPercent: summary.comparisonToBaseline.savingsPercent,
        savingsDollars: summary.comparisonToBaseline.savingsDollars,
        byModel: summary.byModel,
        byDay: summary.byDay,
      },
      topExpensive: summary.topExpensive,
      optimization: {
        score: optimizationScore.score,
        grade: optimizationScore.grade,
        insights: optimizationScore.insights,
        projectedMonthCost: roi.projectedMonthCost,
        potentialSavings: roi.potentialSavings,
        opportunities: roi.optimizationOpportunities,
      },
      dateRange: {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        days: Number(days),
      },
    };
    
    return res.json({ data: response });
  } catch (error) {
    logger.error('Error fetching cost analytics', { error });
    return res.status(500).json({ error: 'Failed to fetch cost analytics' });
  }
});

/**
 * GET /api/admin/analytics/performance/:workspaceId
 * Get performance analytics for workspace
 */
router.get('/performance/:workspaceId', authenticate, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const { days = 30 } = req.query;
    
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - Number(days));
    
    // Get performance summary
    const summary = PerformanceAnalytics.getPerformanceSummary(workspaceId, startDate, endDate);
    
    // Get bottlenecks
    const bottlenecks = PerformanceAnalytics.detectBottlenecks(workspaceId);
    
    // Get optimization opportunities
    const optimizations = PerformanceAnalytics.findOptimizations(workspaceId);
    
    const response = {
      summary: {
        totalOperations: summary.totalOperations,
        successRate: summary.successRate,
        averageLatency: summary.averageLatency,
        p50Latency: summary.p50Latency,
        p95Latency: summary.p95Latency,
        p99Latency: summary.p99Latency,
        averageCost: summary.averageCost,
        averageQuality: summary.averageQuality,
      },
      byOperation: summary.byOperation,
      issues: {
        bottlenecks,
        optimizations,
      },
      dateRange: {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        days: Number(days),
      },
    };
    
    return res.json({ data: response });
  } catch (error) {
    logger.error('Error fetching performance analytics', { error });
    return res.status(500).json({ error: 'Failed to fetch performance analytics' });
  }
});

/**
 * GET /api/admin/analytics/errors
 * Get error statistics
 */
router.get('/errors', authenticate, async (_req, res) => {
  try {
    const stats = ErrorRecoverySystem.getErrorStats();
    
    return res.json({ data: stats });
  } catch (error) {
    logger.error('Error fetching error stats', { error });
    return res.status(500).json({ error: 'Failed to fetch error stats' });
  }
});

/**
 * GET /api/admin/analytics/learning/:workspaceId
 * Get ML learning insights
 */
router.get('/learning/:workspaceId', authenticate, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    
    // Get learning insights
    const insights = LearningEngine.learn(workspaceId);
    
    // Get learning summary
    const summary = LearningEngine.getLearningSummary();
    
    // Get learned patterns
    const patterns = LearningEngine.exportLearning();
    
    const response = {
      summary,
      insights: insights.slice(0, 10), // Top 10
      patterns: patterns.map(p => ({
        model: p.model,
        executions: p.executions,
        successRate: p.successRate,
        avgCost: p.averageCost,
        avgQuality: p.averageQuality,
      })),
    };
    
    return res.json({ data: response });
  } catch (error) {
    logger.error('Error fetching learning analytics', { error });
    return res.status(500).json({ error: 'Failed to fetch learning analytics' });
  }
});

/**
 * GET /api/admin/analytics/models
 * Get all available models and their capabilities
 */
router.get('/models', authenticate, async (_req, res) => {
  try {
    const models = ModelRegistry.getAllModels();
    
    const response = models.map(m => ({
      id: m.id,
      name: m.name,
      displayName: m.displayName,
      provider: m.provider,
      tier: m.tier,
      pricing: m.pricing,
      capabilities: m.capabilities,
    }));
    
    return res.json({ data: response });
  } catch (error) {
    logger.error('Error fetching models', { error });
    return res.status(500).json({ error: 'Failed to fetch models' });
  }
});

/**
 * GET /api/admin/analytics/overview/:workspaceId
 * Get complete analytics overview (all in one)
 */
router.get('/overview/:workspaceId', authenticate, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const { days = 30 } = req.query;
    
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - Number(days));
    
    // Fetch all data in parallel
    const [
      costSummary,
      performanceSummary,
      errorStats,
      learningInsights,
      learningSummary,
    ] = await Promise.all([
      Promise.resolve(CostTracker.getCostSummary(workspaceId, startDate, endDate)),
      Promise.resolve(PerformanceAnalytics.getPerformanceSummary(workspaceId, startDate, endDate)),
      Promise.resolve(ErrorRecoverySystem.getErrorStats()),
      Promise.resolve(LearningEngine.learn(workspaceId)),
      Promise.resolve(LearningEngine.getLearningSummary()),
    ]);
    
    const currentSpend = CostTracker.getCurrentMonthSpend(workspaceId);
    const remainingBudget = CostTracker.getRemainingBudget(workspaceId);
    
    const response = {
      cost: {
        currentSpend,
        remainingBudget: remainingBudget === Infinity ? null : remainingBudget,
        totalCost: costSummary.total,
        savingsPercent: costSummary.comparisonToBaseline.savingsPercent,
        savingsDollars: costSummary.comparisonToBaseline.savingsDollars,
      },
      performance: {
        successRate: performanceSummary.successRate,
        totalOperations: performanceSummary.totalOperations,
        averageLatency: performanceSummary.averageLatency,
        averageQuality: performanceSummary.averageQuality,
      },
      errors: {
        totalErrors: errorStats.totalErrors,
        byType: errorStats.byType,
      },
      learning: {
        dataQuality: learningSummary.dataQuality,
        modelsTracked: learningSummary.modelsTracked,
        totalExecutions: learningSummary.totalExecutions,
        topInsights: learningInsights.slice(0, 5),
      },
      dateRange: {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        days: Number(days),
      },
    };
    
    return res.json({ data: response });
  } catch (error) {
    logger.error('Error fetching analytics overview', { error });
    return res.status(500).json({ error: 'Failed to fetch analytics overview' });
  }
});

/**
 * POST /api/admin/analytics/budget/:workspaceId
 * Set budget for workspace
 */
router.post('/budget/:workspaceId', authenticate, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const { monthlyLimit, alertThreshold = 0.8 } = req.body;
    
    if (!monthlyLimit || monthlyLimit <= 0) {
      return res.status(400).json({ error: 'Invalid monthly limit' });
    }
    
    await CostTracker.setWorkspaceBudget(workspaceId, monthlyLimit, alertThreshold);
    
    return res.json({ 
      data: { 
        workspaceId, 
        monthlyLimit, 
        alertThreshold,
        message: 'Budget updated successfully',
      } 
    });
  } catch (error) {
    logger.error('Error setting budget', { error });
    return res.status(500).json({ error: 'Failed to set budget' });
  }
});

export default router;

