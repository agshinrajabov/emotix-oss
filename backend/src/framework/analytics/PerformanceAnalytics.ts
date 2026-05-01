/**
 * Performance Analytics
 * 
 * Track and analyze system performance for continuous improvement.
 * 
 * Features:
 * - Tool execution metrics
 * - Model performance comparison
 * - Quality scoring
 * - Bottleneck detection
 * - Cost-to-quality ratio analysis
 */

import { logger } from '../../config/logger';

export interface ExecutionMetric {
  timestamp: Date;
  workspaceId?: string; // Optional - some operations may not have workspace context
  agentId?: string;
  
  // Operation details
  operation: 'tool' | 'model' | 'task';
  operationId: string; // tool name, model name, or task id
  
  // Performance
  latency: number; // ms
  success: boolean;
  errorType?: string;
  
  // Cost
  cost?: number;
  
  // Quality (if applicable)
  qualityScore?: number; // 0-100
  userRating?: number; // 1-5
}

export interface PerformanceInsight {
  type: 'bottleneck' | 'optimization' | 'quality' | 'cost';
  severity: 'low' | 'medium' | 'high';
  title: string;
  description: string;
  recommendation: string;
  impact?: string;
}

export class PerformanceAnalytics {
  private static metrics: ExecutionMetric[] = [];
  private static readonly MAX_METRICS = 10000; // Keep last 10k metrics in memory

  /**
   * Record execution metric
   */
  static recordMetric(metric: ExecutionMetric): void {
    this.metrics.push(metric);
    
    // Keep memory bounded
    if (this.metrics.length > this.MAX_METRICS) {
      this.metrics = this.metrics.slice(-this.MAX_METRICS);
    }
    
    logger.debug('📊 Metric recorded', {
      operation: metric.operation,
      operationId: metric.operationId,
      latency: `${metric.latency}ms`,
      success: metric.success,
      cost: metric.cost ? `$${metric.cost.toFixed(6)}` : undefined,
    });
  }

  /**
   * Get performance summary
   */
  static getPerformanceSummary(
    workspaceId: string,
    startDate: Date,
    endDate: Date
  ): {
    totalOperations: number;
    successRate: number;
    averageLatency: number;
    p50Latency: number;
    p95Latency: number;
    p99Latency: number;
    averageCost: number;
    averageQuality: number;
    byOperation: Record<string, {
      count: number;
      successRate: number;
      avgLatency: number;
      avgCost: number;
      avgQuality: number;
    }>;
  } {
    const filtered = this.metrics.filter(
      m => m.workspaceId === workspaceId && 
           m.timestamp >= startDate && 
           m.timestamp <= endDate
    );
    
    if (filtered.length === 0) {
      return {
        totalOperations: 0,
        successRate: 0,
        averageLatency: 0,
        p50Latency: 0,
        p95Latency: 0,
        p99Latency: 0,
        averageCost: 0,
        averageQuality: 0,
        byOperation: {},
      };
    }
    
    // Overall metrics
    const totalOperations = filtered.length;
    const successCount = filtered.filter(m => m.success).length;
    const successRate = (successCount / totalOperations) * 100;
    
    const latencies = filtered.map(m => m.latency).sort((a, b) => a - b);
    const averageLatency = latencies.reduce((sum, l) => sum + l, 0) / latencies.length;
    const p50Latency = latencies[Math.floor(latencies.length * 0.5)];
    const p95Latency = latencies[Math.floor(latencies.length * 0.95)];
    const p99Latency = latencies[Math.floor(latencies.length * 0.99)];
    
    const costs = filtered.filter(m => m.cost !== undefined).map(m => m.cost!);
    const averageCost = costs.length > 0 ? costs.reduce((sum, c) => sum + c, 0) / costs.length : 0;
    
    const qualities = filtered.filter(m => m.qualityScore !== undefined).map(m => m.qualityScore!);
    const averageQuality = qualities.length > 0 ? qualities.reduce((sum, q) => sum + q, 0) / qualities.length : 0;
    
    // By operation
    const byOperation: Record<string, {
      count: number;
      successRate: number;
      avgLatency: number;
      avgCost: number;
      avgQuality: number;
    }> = {};
    
    const operationGroups = this.groupBy(filtered, m => m.operationId);
    
    for (const [operationId, metrics] of Object.entries(operationGroups)) {
      const opSuccessRate = (metrics.filter(m => m.success).length / metrics.length) * 100;
      const opAvgLatency = metrics.reduce((sum, m) => sum + m.latency, 0) / metrics.length;
      const opCosts = metrics.filter(m => m.cost !== undefined).map(m => m.cost!);
      const opAvgCost = opCosts.length > 0 ? opCosts.reduce((sum, c) => sum + c, 0) / opCosts.length : 0;
      const opQualities = metrics.filter(m => m.qualityScore !== undefined).map(m => m.qualityScore!);
      const opAvgQuality = opQualities.length > 0 ? opQualities.reduce((sum, q) => sum + q, 0) / opQualities.length : 0;
      
      byOperation[operationId] = {
        count: metrics.length,
        successRate: opSuccessRate,
        avgLatency: opAvgLatency,
        avgCost: opAvgCost,
        avgQuality: opAvgQuality,
      };
    }
    
    return {
      totalOperations,
      successRate,
      averageLatency,
      p50Latency,
      p95Latency,
      p99Latency,
      averageCost,
      averageQuality,
      byOperation,
    };
  }

  /**
   * Detect bottlenecks
   */
  static detectBottlenecks(workspaceId: string): PerformanceInsight[] {
    const insights: PerformanceInsight[] = [];
    const recentMetrics = this.metrics.filter(
      m => m.workspaceId === workspaceId && 
           m.timestamp > new Date(Date.now() - 24 * 60 * 60 * 1000) // Last 24h
    );
    
    if (recentMetrics.length === 0) return insights;
    
    // Group by operation
    const operationGroups = this.groupBy(recentMetrics, m => m.operationId);
    
    for (const [operationId, metrics] of Object.entries(operationGroups)) {
      const avgLatency = metrics.reduce((sum, m) => sum + m.latency, 0) / metrics.length;
      const successRate = (metrics.filter(m => m.success).length / metrics.length) * 100;
      
      // Slow operation (>30s average)
      if (avgLatency > 30000) {
        insights.push({
          type: 'bottleneck',
          severity: 'high',
          title: `Slow operation: ${operationId}`,
          description: `Average latency: ${(avgLatency / 1000).toFixed(1)}s`,
          recommendation: 'Consider optimizing this operation or using a faster model',
          impact: `${metrics.length} operations affected in last 24h`,
        });
      }
      
      // Low success rate (<90%)
      if (successRate < 90 && metrics.length > 5) {
        insights.push({
          type: 'bottleneck',
          severity: successRate < 70 ? 'high' : 'medium',
          title: `Low success rate: ${operationId}`,
          description: `Success rate: ${successRate.toFixed(1)}%`,
          recommendation: 'Review error logs and implement better error handling',
          impact: `${metrics.filter(m => !m.success).length} failures in last 24h`,
        });
      }
    }
    
    // Overall performance issues
    const overallSuccessRate = (recentMetrics.filter(m => m.success).length / recentMetrics.length) * 100;
    if (overallSuccessRate < 95) {
      insights.push({
        type: 'quality',
        severity: 'medium',
        title: 'Overall success rate below target',
        description: `Current: ${overallSuccessRate.toFixed(1)}%, Target: 95%+`,
        recommendation: 'Review error patterns and implement recovery strategies',
        impact: `${recentMetrics.filter(m => !m.success).length} failures in last 24h`,
      });
    }
    
    return insights.sort((a, b) => {
      const severityOrder = { high: 3, medium: 2, low: 1 };
      return severityOrder[b.severity] - severityOrder[a.severity];
    });
  }

  /**
   * Find optimization opportunities
   */
  static findOptimizations(workspaceId: string): PerformanceInsight[] {
    const insights: PerformanceInsight[] = [];
    const recentMetrics = this.metrics.filter(
      m => m.workspaceId === workspaceId && 
           m.timestamp > new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) // Last 7 days
    );
    
    if (recentMetrics.length === 0) return insights;
    
    // Analyze cost-to-quality ratio
    const withCostAndQuality = recentMetrics.filter(m => m.cost !== undefined && m.qualityScore !== undefined);
    
    if (withCostAndQuality.length > 10) {
      const avgCost = withCostAndQuality.reduce((sum, m) => sum + m.cost!, 0) / withCostAndQuality.length;
      const avgQuality = withCostAndQuality.reduce((sum, m) => sum + m.qualityScore!, 0) / withCostAndQuality.length;
      
      // High cost, low quality
      if (avgCost > 0.01 && avgQuality < 70) {
        insights.push({
          type: 'cost',
          severity: 'high',
          title: 'Poor cost-to-quality ratio',
          description: `Average cost: $${avgCost.toFixed(4)}, Average quality: ${avgQuality.toFixed(1)}`,
          recommendation: 'Consider using cheaper models or optimizing prompts',
          impact: 'Potential 30-50% cost savings',
        });
      }
      
      // High quality, maybe can use cheaper
      if (avgQuality > 90 && avgCost > 0.005) {
        insights.push({
          type: 'optimization',
          severity: 'medium',
          title: 'Over-engineering detected',
          description: `Quality ${avgQuality.toFixed(1)} is excellent - cheaper models may suffice`,
          recommendation: 'Test cheaper models (DeepSeek, GPT-4o-mini) for similar results',
          impact: 'Potential 50-80% cost savings without quality loss',
        });
      }
    }
    
    return insights;
  }

  /**
   * Calculate quality score for deliverable
   */
  static calculateQualityScore(deliverable: {
    content: any;
    type: string;
    analysis?: any;
    userRating?: number;
  }): number {
    let score = 50; // Base score
    
    // Factor 1: Has content (20 points)
    if (deliverable.content && Object.keys(deliverable.content).length > 0) {
      score += 20;
    }
    
    // Factor 2: Has analysis (15 points)
    if (deliverable.analysis && Object.keys(deliverable.analysis).length > 0) {
      score += 15;
    }
    
    // Factor 3: User rating (15 points)
    if (deliverable.userRating) {
      score += (deliverable.userRating / 5) * 15;
    }
    
    // Factor 4: Content completeness (varies by type)
    // TODO: Type-specific validation
    
    return Math.min(100, Math.max(0, score));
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

  /**
   * Export metrics for external analysis
   */
  static exportMetrics(workspaceId: string): ExecutionMetric[] {
    return this.metrics.filter(m => m.workspaceId === workspaceId);
  }

  /**
   * Clear old metrics
   */
  static clearOldMetrics(daysToKeep: number = 30): void {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.setDate(-daysToKeep));
    
    const before = this.metrics.length;
    this.metrics = this.metrics.filter(m => m.timestamp >= cutoffDate);
    const after = this.metrics.length;
    
    logger.info(`🧹 Cleared ${before - after} old metrics (keeping ${daysToKeep} days)`);
  }
}

// Auto-cleanup old metrics every day
setInterval(() => {
  PerformanceAnalytics.clearOldMetrics(30);
}, 24 * 60 * 60 * 1000);

