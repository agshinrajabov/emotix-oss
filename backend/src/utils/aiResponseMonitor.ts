/**
 * AI Response Monitor - Production-Ready Monitoring for AI JSON Responses
 * 
 * This utility tracks and alerts on common AI response issues to prevent
 * future problems before they impact users.
 * 
 * @author Emotix Team
 * @created 2025-11-08
 */

import { logger } from '../config/logger';

interface ResponseMetrics {
  toolName: string;
  expectedFields: string[];
  receivedFields: string[];
  missingFields: string[];
  emptyArrayFields: string[];
  undefinedFields: string[];
  alternativeFieldsUsed: string[];
  parseStrategy: string;
  repaired: boolean;
  timestamp: Date;
}

interface AlertThresholds {
  missingFieldsThreshold: number; // Alert if X% of responses have missing fields
  emptyArrayThreshold: number; // Alert if X% have empty critical arrays
  windowSize: number; // Number of responses to track
}

class AIResponseMonitor {
  private metrics: ResponseMetrics[] = [];
  private readonly thresholds: AlertThresholds = {
    missingFieldsThreshold: 0.2, // 20% threshold
    emptyArrayThreshold: 0.15, // 15% threshold
    windowSize: 50, // Track last 50 responses per tool
  };

  /**
   * Track a tool response and check for issues
   */
  public trackResponse(metrics: ResponseMetrics): void {
    // Add to metrics
    this.metrics.push(metrics);

    // Keep only last N responses per tool
    this.pruneMetrics(metrics.toolName);

    // Immediate logging for this response
    if (metrics.missingFields.length > 0 || metrics.emptyArrayFields.length > 0) {
      logger.warn('⚠️ AI Response Issue Detected', {
        toolName: metrics.toolName,
        missingFields: metrics.missingFields,
        emptyArrayFields: metrics.emptyArrayFields,
        undefinedFields: metrics.undefinedFields,
        alternativeFieldsUsed: metrics.alternativeFieldsUsed,
        parseStrategy: metrics.parseStrategy,
        repaired: metrics.repaired,
      });
    }

    // Check if we need to alert
    this.checkThresholds(metrics.toolName);
  }

  /**
   * Check if alert thresholds are exceeded for a specific tool
   */
  private checkThresholds(toolName: string): void {
    const toolMetrics = this.metrics.filter(m => m.toolName === toolName);
    
    if (toolMetrics.length < 10) return; // Need at least 10 samples

    // Calculate percentages
    const missingFieldsRate = toolMetrics.filter(m => m.missingFields.length > 0).length / toolMetrics.length;
    const emptyArrayRate = toolMetrics.filter(m => m.emptyArrayFields.length > 0).length / toolMetrics.length;
    const alternativeFieldRate = toolMetrics.filter(m => m.alternativeFieldsUsed.length > 0).length / toolMetrics.length;

    // Alert if thresholds exceeded
    if (missingFieldsRate > this.thresholds.missingFieldsThreshold) {
      logger.error('🚨 ALERT: High rate of missing fields detected', {
        toolName,
        rate: `${(missingFieldsRate * 100).toFixed(1)}%`,
        threshold: `${(this.thresholds.missingFieldsThreshold * 100).toFixed(1)}%`,
        sampleSize: toolMetrics.length,
        recommendation: 'Review AI prompt - field names may need clarification',
      });
    }

    if (emptyArrayRate > this.thresholds.emptyArrayThreshold) {
      logger.error('🚨 ALERT: High rate of empty arrays detected', {
        toolName,
        rate: `${(emptyArrayRate * 100).toFixed(1)}%`,
        threshold: `${(this.thresholds.emptyArrayThreshold * 100).toFixed(1)}%`,
        sampleSize: toolMetrics.length,
        recommendation: 'Review AI prompt - may need explicit array size requirements',
      });
    }

    if (alternativeFieldRate > 0.3) {
      logger.warn('⚠️ NOTICE: High rate of alternative field usage', {
        toolName,
        rate: `${(alternativeFieldRate * 100).toFixed(1)}%`,
        sampleSize: toolMetrics.length,
        recommendation: 'AI is frequently using alternative field names - consider updating prompt',
      });
    }
  }

  /**
   * Keep only recent metrics for a tool
   */
  private pruneMetrics(toolName: string): void {
    const toolMetrics = this.metrics.filter(m => m.toolName === toolName);
    
    if (toolMetrics.length > this.thresholds.windowSize) {
      // Remove oldest metrics for this tool
      const toRemove = toolMetrics.length - this.thresholds.windowSize;
      const oldestTimestamp = toolMetrics[toRemove - 1].timestamp;
      
      this.metrics = this.metrics.filter(
        m => m.toolName !== toolName || m.timestamp > oldestTimestamp
      );
    }
  }

  /**
   * Get summary statistics for a tool
   */
  public getToolStats(toolName: string): {
    totalResponses: number;
    missingFieldsRate: number;
    emptyArrayRate: number;
    alternativeFieldRate: number;
    repairRate: number;
  } | null {
    const toolMetrics = this.metrics.filter(m => m.toolName === toolName);
    
    if (toolMetrics.length === 0) return null;

    return {
      totalResponses: toolMetrics.length,
      missingFieldsRate: toolMetrics.filter(m => m.missingFields.length > 0).length / toolMetrics.length,
      emptyArrayRate: toolMetrics.filter(m => m.emptyArrayFields.length > 0).length / toolMetrics.length,
      alternativeFieldRate: toolMetrics.filter(m => m.alternativeFieldsUsed.length > 0).length / toolMetrics.length,
      repairRate: toolMetrics.filter(m => m.repaired).length / toolMetrics.length,
    };
  }

  /**
   * Get overall system health
   */
  public getSystemHealth(): {
    totalTools: number;
    totalResponses: number;
    averageMissingFieldsRate: number;
    averageEmptyArrayRate: number;
    averageRepairRate: number;
  } {
    const tools = [...new Set(this.metrics.map(m => m.toolName))];
    
    if (this.metrics.length === 0) {
      return {
        totalTools: 0,
        totalResponses: 0,
        averageMissingFieldsRate: 0,
        averageEmptyArrayRate: 0,
        averageRepairRate: 0,
      };
    }

    return {
      totalTools: tools.length,
      totalResponses: this.metrics.length,
      averageMissingFieldsRate: this.metrics.filter(m => m.missingFields.length > 0).length / this.metrics.length,
      averageEmptyArrayRate: this.metrics.filter(m => m.emptyArrayFields.length > 0).length / this.metrics.length,
      averageRepairRate: this.metrics.filter(m => m.repaired).length / this.metrics.length,
    };
  }
}

// Export singleton instance
export const aiResponseMonitor = new AIResponseMonitor();
export type { ResponseMetrics };

