/**
 * Learning Engine
 * 
 * MACHINE LEARNING - System learns from execution history!
 * 
 * Features:
 * - Learn which models perform best for which tasks
 * - Learn optimal cost-quality trade-offs
 * - Predict task success probability
 * - Recommend optimizations based on patterns
 * - Auto-improve over time
 */

import { logger } from '../../config/logger';
import { PerformanceAnalytics, ExecutionMetric } from '../analytics/PerformanceAnalytics';

export interface ModelPerformanceHistory {
  model: string;
  executions: number;
  successRate: number;
  averageLatency: number;
  averageCost: number;
  averageQuality: number;
  
  // By task complexity
  byComplexity: {
    simple: { successRate: number; avgCost: number; avgQuality: number };
    medium: { successRate: number; avgCost: number; avgQuality: number };
    complex: { successRate: number; avgCost: number; avgQuality: number };
  };
}

export interface LearningInsight {
  type: 'model_recommendation' | 'cost_optimization' | 'quality_improvement' | 'performance_warning';
  priority: 'low' | 'medium' | 'high';
  title: string;
  description: string;
  recommendation: string;
  confidence: number; // 0-1
  expectedImpact: string;
  learnedFrom: {
    executionCount: number;
    timeSpan: string;
  };
}

export class LearningEngine {
  private static modelHistory: Map<string, ModelPerformanceHistory> = new Map();
  private static lastLearningUpdate = new Date();

  /**
   * Learn from execution patterns
   * Call this periodically (e.g., daily) to update learned patterns
   */
  static learn(workspaceId: string): LearningInsight[] {
    logger.info('🧠 Learning from execution history', { workspaceId });

    const insights: LearningInsight[] = [];
    
    // Get historical data (last 30 days)
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 30);
    const endDate = new Date();
    
    const metrics = PerformanceAnalytics.exportMetrics(workspaceId);
    const filteredMetrics = metrics.filter(m => m.timestamp >= startDate && m.timestamp <= endDate);
    
    if (filteredMetrics.length < 50) {
      logger.info('📊 Not enough data for learning yet', { 
        workspaceId,
        metricsCount: filteredMetrics.length,
        minimumRequired: 50,
      });
      return insights;
    }

    // Update model history
    this.updateModelHistory(filteredMetrics);
    
    // Generate insights
    insights.push(...this.findModelRecommendations(workspaceId));
    insights.push(...this.findCostOptimizations(workspaceId));
    insights.push(...this.findQualityImprovements(workspaceId));
    
    // Sort by priority and confidence
    insights.sort((a, b) => {
      const priorityOrder = { high: 3, medium: 2, low: 1 };
      if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
        return priorityOrder[b.priority] - priorityOrder[a.priority];
      }
      return b.confidence - a.confidence;
    });
    
    this.lastLearningUpdate = new Date();
    
    logger.info('🧠 Learning complete', {
      workspaceId,
      insightsGenerated: insights.length,
      metricsAnalyzed: filteredMetrics.length,
    });
    
    return insights.slice(0, 10); // Top 10 insights
  }

  /**
   * Update model performance history
   */
  private static updateModelHistory(metrics: ExecutionMetric[]): void {
    const modelGroups = this.groupBy(metrics.filter(m => m.operation === 'model'), m => m.operationId);
    
    for (const [model, executions] of Object.entries(modelGroups)) {
      const successRate = (executions.filter(e => e.success).length / executions.length) * 100;
      const avgLatency = executions.reduce((sum, e) => sum + e.latency, 0) / executions.length;
      
      const withCost = executions.filter(e => e.cost !== undefined);
      const avgCost = withCost.length > 0 
        ? withCost.reduce((sum, e) => sum + e.cost!, 0) / withCost.length 
        : 0;
      
      const withQuality = executions.filter(e => e.qualityScore !== undefined);
      const avgQuality = withQuality.length > 0
        ? withQuality.reduce((sum, e) => sum + e.qualityScore!, 0) / withQuality.length
        : 0;
      
      // TODO: Track by complexity (need to add complexity to metrics)
      const history: ModelPerformanceHistory = {
        model,
        executions: executions.length,
        successRate,
        averageLatency: avgLatency,
        averageCost: avgCost,
        averageQuality: avgQuality,
        byComplexity: {
          simple: { successRate: 0, avgCost: 0, avgQuality: 0 },
          medium: { successRate: 0, avgCost: 0, avgQuality: 0 },
          complex: { successRate: 0, avgCost: 0, avgQuality: 0 },
        },
      };
      
      this.modelHistory.set(model, history);
    }
  }

  /**
   * Find model recommendations based on learned patterns
   */
  private static findModelRecommendations(_workspaceId: string): LearningInsight[] {
    const insights: LearningInsight[] = [];
    
    // Compare model performance
    const histories = Array.from(this.modelHistory.values());
    
    if (histories.length < 2) return insights;
    
    // Find best cost-to-quality ratio
    const withCostAndQuality = histories.filter(h => h.averageCost > 0 && h.averageQuality > 0);
    
    if (withCostAndQuality.length >= 2) {
      // Sort by quality per dollar
      const sorted = withCostAndQuality
        .map(h => ({
          model: h.model,
          qualityPerDollar: h.averageQuality / h.averageCost,
          quality: h.averageQuality,
          cost: h.averageCost,
          executions: h.executions,
        }))
        .sort((a, b) => b.qualityPerDollar - a.qualityPerDollar);
      
      const best = sorted[0];
      const worst = sorted[sorted.length - 1];
      
      if (worst.qualityPerDollar < best.qualityPerDollar * 0.5 && worst.executions > 10) {
        // Found inefficient model usage
        insights.push({
          type: 'model_recommendation',
          priority: 'high',
          title: `Switch from ${worst.model} to ${best.model}`,
          description: `${best.model} delivers ${(best.qualityPerDollar / worst.qualityPerDollar * 100).toFixed(0)}% better quality per dollar`,
          recommendation: `Use ${best.model} for similar tasks - Quality: ${best.quality.toFixed(0)}, Cost: $${best.cost.toFixed(4)}`,
          confidence: Math.min(best.executions / 50, 1.0),
          expectedImpact: `${((1 - worst.cost / best.cost) * 100).toFixed(0)}% cost savings with equal or better quality`,
          learnedFrom: {
            executionCount: best.executions + worst.executions,
            timeSpan: '30 days',
          },
        });
      }
    }
    
    // Find underperforming models
    for (const history of histories) {
      if (history.successRate < 90 && history.executions > 20) {
        insights.push({
          type: 'performance_warning',
          priority: 'medium',
          title: `${history.model} has low success rate`,
          description: `Success rate: ${history.successRate.toFixed(1)}% (${history.executions} executions)`,
          recommendation: 'Review error patterns and consider alternative models',
          confidence: Math.min(history.executions / 100, 1.0),
          expectedImpact: 'Improved reliability',
          learnedFrom: {
            executionCount: history.executions,
            timeSpan: '30 days',
          },
        });
      }
    }
    
    return insights;
  }

  /**
   * Find cost optimization opportunities
   */
  private static findCostOptimizations(_workspaceId: string): LearningInsight[] {
    const insights: LearningInsight[] = [];
    
    // Find expensive but low-quality executions
    const histories = Array.from(this.modelHistory.values());
    
    for (const history of histories) {
      if (history.averageCost > 0.01 && history.averageQuality < 70 && history.executions > 10) {
        // Expensive + low quality = optimization opportunity
        
        // Find cheaper alternative
        const cheaperModels = histories.filter(
          h => h.averageCost < history.averageCost * 0.5 && 
               h.averageQuality >= history.averageQuality
        );
        
        if (cheaperModels.length > 0) {
          const alternative = cheaperModels[0];
          const potentialSavings = (history.averageCost - alternative.averageCost) * history.executions;
          
          insights.push({
            type: 'cost_optimization',
            priority: 'high',
            title: `Replace ${history.model} with cheaper alternative`,
            description: `${history.model} costs $${history.averageCost.toFixed(4)} with ${history.averageQuality.toFixed(0)} quality`,
            recommendation: `Use ${alternative.model} instead - Same quality, $${alternative.averageCost.toFixed(4)} cost`,
            confidence: 0.8,
            expectedImpact: `$${potentialSavings.toFixed(2)} monthly savings`,
            learnedFrom: {
              executionCount: history.executions,
              timeSpan: '30 days',
            },
          });
        }
      }
    }
    
    return insights;
  }

  /**
   * Find quality improvement opportunities
   */
  private static findQualityImprovements(_workspaceId: string): LearningInsight[] {
    const insights: LearningInsight[] = [];
    
    const histories = Array.from(this.modelHistory.values());
    
    // Find low quality but cheap executions that could be upgraded
    for (const history of histories) {
      if (history.averageQuality < 70 && history.averageCost < 0.005 && history.executions > 20) {
        // Low quality + cheap = potential for upgrade
        
        const betterModels = histories.filter(
          h => h.averageQuality > history.averageQuality + 15 &&
               h.averageCost < 0.02 // Still reasonable cost
        );
        
        if (betterModels.length > 0) {
          const upgrade = betterModels[0];
          const costIncrease = (upgrade.averageCost - history.averageCost) * history.executions;
          const qualityImprovement = upgrade.averageQuality - history.averageQuality;
          
          insights.push({
            type: 'quality_improvement',
            priority: 'medium',
            title: `Upgrade ${history.model} for better quality`,
            description: `Current quality: ${history.averageQuality.toFixed(0)}, Potential: ${upgrade.averageQuality.toFixed(0)}`,
            recommendation: `Use ${upgrade.model} - +${qualityImprovement.toFixed(0)} quality for only +$${costIncrease.toFixed(2)}/month`,
            confidence: 0.75,
            expectedImpact: `${qualityImprovement.toFixed(0)} point quality improvement`,
            learnedFrom: {
              executionCount: history.executions,
              timeSpan: '30 days',
            },
          });
        }
      }
    }
    
    return insights;
  }

  /**
   * Predict task success probability
   */
  static predictSuccess(
    model: string,
    taskComplexity: 'simple' | 'medium' | 'complex'
  ): number {
    const history = this.modelHistory.get(model);
    
    if (!history || history.executions < 10) {
      return 0.95; // Default optimistic estimate
    }
    
    // Use complexity-specific data if available
    const complexityData = history.byComplexity[taskComplexity];
    if (complexityData.successRate > 0) {
      return complexityData.successRate / 100;
    }
    
    // Fall back to overall success rate
    return history.successRate / 100;
  }

  /**
   * Get best model for task based on learned patterns
   */
  static getBestModelForTask(
    _taskComplexity: 'simple' | 'medium' | 'complex',
    priority: 'cost' | 'quality' | 'speed'
  ): string | null {
    const histories = Array.from(this.modelHistory.values());
    
    if (histories.length === 0) return null;
    
    // Filter by minimum execution count (need enough data)
    const reliableHistories = histories.filter(h => h.executions >= 10);
    
    if (reliableHistories.length === 0) return null;
    
    // Score based on priority
    const scored = reliableHistories.map(h => {
      let score = 0;
      
      if (priority === 'cost') {
        // Lower cost = higher score
        score = 1000 / (h.averageCost * 1000 + 1);
      } else if (priority === 'quality') {
        // Higher quality = higher score
        score = h.averageQuality;
      } else if (priority === 'speed') {
        // Lower latency = higher score
        score = 1000000 / (h.averageLatency + 1000);
      }
      
      // Bonus for high success rate
      score *= (h.successRate / 100);
      
      return { model: h.model, score };
    });
    
    scored.sort((a, b) => b.score - a.score);
    
    return scored[0]?.model || null;
  }

  /**
   * Get learning statistics
   */
  static getLearningSummary(): {
    modelsTracked: number;
    totalExecutions: number;
    lastUpdate: Date;
    dataQuality: 'insufficient' | 'low' | 'good' | 'excellent';
  } {
    const totalExecutions = Array.from(this.modelHistory.values())
      .reduce((sum, h) => sum + h.executions, 0);
    
    let dataQuality: 'insufficient' | 'low' | 'good' | 'excellent';
    if (totalExecutions < 50) {
      dataQuality = 'insufficient';
    } else if (totalExecutions < 200) {
      dataQuality = 'low';
    } else if (totalExecutions < 1000) {
      dataQuality = 'good';
    } else {
      dataQuality = 'excellent';
    }
    
    return {
      modelsTracked: this.modelHistory.size,
      totalExecutions,
      lastUpdate: this.lastLearningUpdate,
      dataQuality,
    };
  }

  /**
   * Export learned patterns (for debugging/analysis)
   */
  static exportLearning(): ModelPerformanceHistory[] {
    return Array.from(this.modelHistory.values());
  }

  /**
   * Group array by key function
   */
  private static groupBy<T>(array: T[], keyFn: (item: T) => string): Record<string, T[]> {
    return array.reduce((groups, item) => {
      const key = keyFn(item);
      if (!groups[key]) {
        groups[key] = [];
      }
      groups[key].push(item);
      return groups;
    }, {} as Record<string, T[]>);
  }
}

// Auto-learn every 6 hours
setInterval(() => {
  // TODO: Learn for all workspaces
  logger.info('🧠 Scheduled learning update triggered');
}, 6 * 60 * 60 * 1000);

