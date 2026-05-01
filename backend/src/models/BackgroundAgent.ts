import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Workspace } from './Workspace';

export type BackgroundAgentType = 'project_monitor' | 'market_researcher' | 'competitor_analyzer' | 'trend_detector';
export type BackgroundAgentStatus = 'active' | 'paused' | 'disabled';

/**
 * BackgroundAgent Entity
 * Represents autonomous agents that work in the background to provide continuous value
 * - Monitor projects 24/7
 * - Research market trends
 * - Analyze competitors
 * - Generate proactive suggestions
 */
@Entity('background_agents')
export class BackgroundAgent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workspaceId: string;

  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace: Workspace;

  @Column({
    type: 'enum',
    enum: ['project_monitor', 'market_researcher', 'competitor_analyzer', 'trend_detector'],
  })
  type: BackgroundAgentType;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['active', 'paused', 'disabled'],
    default: 'active',
  })
  status: BackgroundAgentStatus;

  /**
   * Cron schedule expression
   * Examples:
   * - '0 9 * * 1' = Every Monday at 9 AM
   * - '0 0 * * *' = Every day at midnight
   * - '0 *\/6 * * *' = Every 6 hours
   */
  @Column({ type: 'varchar', length: 50 })
  schedule: string;

  /**
   * Configuration for agent behavior
   */
  @Column('jsonb')
  config: {
    // Scope of work
    scope: {
      projectIds?: string[];
      includeAllProjects?: boolean;
      taskTypes?: string[];
    };
    
    // Frequency settings
    frequency: {
      maxJobsPerDay?: number;
      minHoursBetweenJobs?: number;
    };
    
    // Action permissions
    permissions: {
      canCreateTasks?: boolean;
      canUpdateTasks?: boolean;
      canSendNotifications?: boolean;
      requiresApproval?: boolean;
    };
    
    // Cost management
    costLimits: {
      maxTokensPerJob?: number;
      maxCostPerDay?: number; // in USD cents
    };
    
    // Notification preferences
    notifications: {
      email?: boolean;
      inApp?: boolean;
      slack?: boolean;
    };
  };

  /**
   * Statistics and tracking
   */
  @Column('jsonb', { nullable: true })
  stats: {
    totalJobsRun?: number;
    lastJobRunAt?: string;
    lastJobStatus?: 'success' | 'failed' | 'partial';
    totalTasksCreated?: number;
    totalInsightsGenerated?: number;
    totalTokensUsed?: number;
    totalCostUSD?: number;
    avgJobDurationMs?: number;
  } | null;

  /**
   * Last job result (for monitoring)
   */
  @Column('jsonb', { nullable: true })
  lastJobResult: {
    startedAt?: string;
    completedAt?: string;
    status?: 'success' | 'failed' | 'partial';
    summary?: string;
    insights?: string[];
    tasksCreated?: number;
    tokensUsed?: number;
    costUSD?: number;
    error?: string;
  } | null;

  /**
   * Next scheduled run time (calculated by Bull)
   */
  @Column({ type: 'timestamp', nullable: true })
  nextRunAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

