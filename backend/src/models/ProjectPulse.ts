import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Project } from './Project';

/**
 * PulseInsightType - Categories of insights generated
 */
export type PulseInsightType = 'positive' | 'warning' | 'opportunity' | 'neutral';
export type PulseInsightSource = 'internal' | 'competitor' | 'market' | 'analytics';
export type PulseHealthTrend = 'improving' | 'stable' | 'declining';
export type PulseSuggestedTaskStatus = 'pending' | 'approved' | 'dismissed' | 'executed';

/**
 * Insight structure within a pulse
 */
export interface PulseInsight {
  id: string;
  type: PulseInsightType;
  title: string;
  description: string;
  source: PulseInsightSource;
  priority: number; // 1-5, higher is more important
  createdAt: string;
}

/**
 * Suggested task structure within a pulse
 */
export interface PulseSuggestedTask {
  id: string;
  title: string;
  description: string;
  assignToRole: string;
  tool: string; // create_market_research, create_ui_design, etc.
  priority: 'high' | 'medium' | 'low';
  estimatedCredits: number;
  status: PulseSuggestedTaskStatus;
  approvedAt?: string;
  executedAt?: string;
  resultTaskId?: string; // Link to actual Task if executed
}

/**
 * Analytics metrics from external integrations
 */
export interface PulseMetrics {
  // Traffic data (from GA4)
  traffic?: {
    totalUsers: number;
    totalSessions: number;
    totalPageviews: number;
    bounceRate: number;
    changeFromLastWeek?: number; // percentage
  };
  
  // Competitor updates (from market research)
  competitors?: {
    updatesDetected: number;
    significantChanges: string[];
  };
  
  // Market trends
  trends?: {
    keywords: string[];
    opportunities: string[];
  };
}

/**
 * ProjectPulse Entity
 * 
 * Represents a weekly AI-generated health check for a project.
 * Generated automatically by BackgroundAgentService every week.
 * 
 * Credit Model (Hybrid):
 * - Pulse generation: FREE (platform cost)
 * - Suggested task execution: CREDITS (when user approves)
 */
@Entity('project_pulses')
@Index(['projectId', 'year', 'weekNumber'], { unique: true })
export class ProjectPulse {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Project;

  /**
   * Week identification
   */
  @Column({ type: 'int' })
  weekNumber: number; // 1-52

  @Column({ type: 'int' })
  year: number;

  /**
   * Health Assessment
   */
  @Column({ type: 'int', default: 50 })
  healthScore: number; // 0-100

  @Column({
    type: 'enum',
    enum: ['improving', 'stable', 'declining'],
    default: 'stable',
  })
  healthTrend: PulseHealthTrend;

  /**
   * AI-Generated Insights
   * Array of observations, warnings, and opportunities
   */
  @Column('jsonb', { default: [] })
  insights: PulseInsight[];

  /**
   * Suggested Tasks
   * Tasks recommended by AI, pending user approval
   */
  @Column('jsonb', { default: [] })
  suggestedTasks: PulseSuggestedTask[];

  /**
   * External Metrics
   * Data pulled from integrations (GA4, etc.)
   */
  @Column('jsonb', { nullable: true })
  metrics: PulseMetrics | null;

  /**
   * Generation metadata
   */
  @Column('jsonb', { nullable: true })
  generationMeta: {
    tokensUsed?: number;
    modelUsed?: string;
    durationMs?: number;
    agentId?: string; // BackgroundAgent that generated this
  } | null;

  /**
   * Engagement tracking
   */
  @Column({ type: 'timestamp', nullable: true })
  emailSentAt: Date | null;

  /** @deprecated No tracking pixel implemented — column kept to avoid migration */
  @Column({ type: 'timestamp', nullable: true })
  emailOpenedAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  viewedAt: Date | null;

  @Column({ type: 'int', default: 0 })
  tasksApproved: number;

  @Column({ type: 'int', default: 0 })
  tasksDismissed: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
