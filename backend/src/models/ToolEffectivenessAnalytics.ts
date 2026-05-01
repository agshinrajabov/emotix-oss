import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * ToolEffectivenessAnalytics Entity
 * Tracks which tools produce the best results for autonomous workflow optimization
 *
 * Used by the autonomous system to:
 * - Learn which tools work best for specific task types
 * - Adjust quality predictions based on historical tool performance
 * - Recommend better tool selection for future tasks
 */

@Entity('tool_effectiveness_analytics')
@Index(['workspaceId', 'toolName'])
@Index(['toolName'])
export class ToolEffectivenessAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  workspaceId: string;

  @Column('varchar', { length: 100 })
  toolName: string;

  // Aggregated metrics
  @Column('int', { default: 0 })
  totalExecutions: number;

  @Column('int', { default: 0 })
  successfulExecutions: number;

  @Column('int', { default: 0 })
  failedExecutions: number;

  // Quality metrics
  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  avgQualityScore: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  avgPredictedQuality: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  predictionAccuracy: number; // How close predictions are to actual

  // Cost efficiency
  @Column('decimal', { precision: 10, scale: 4, default: 0 })
  avgCostPerExecution: number;

  @Column('decimal', { precision: 10, scale: 4, default: 0 })
  totalCost: number;

  // Time metrics
  @Column('int', { default: 0 })
  avgExecutionTimeMs: number;

  @Column('int', { default: 0 })
  minExecutionTimeMs: number;

  @Column('int', { default: 0 })
  maxExecutionTimeMs: number;

  // Retry metrics
  @Column('int', { default: 0 })
  totalRetries: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  avgRetriesPerExecution: number;

  // Success rate by context
  @Column('jsonb', { default: {} })
  successRateByTaskType: Record<string, { total: number; successful: number; rate: number }>;

  // Quality distribution
  @Column('jsonb', { default: {} })
  qualityDistribution: {
    excellent: number; // 90-100
    good: number;      // 70-89
    fair: number;      // 50-69
    poor: number;      // 0-49
  };

  // Trend data (last 30 days)
  @Column('jsonb', { default: [] })
  dailyMetrics: Array<{
    date: string;
    executions: number;
    successRate: number;
    avgQuality: number;
    totalCost: number;
  }>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
