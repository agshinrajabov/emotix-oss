import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * AIDirectorMemory Entity
 * Persistent storage for AI Director memory across server restarts
 *
 * Previously stored in-memory (Map<workspaceId, DirectorMemory>)
 * Now persisted to database for durability
 */

export interface DirectorDecision {
  id: string;
  type: 'task_assignment' | 'quality_review' | 'resource_allocation' | 'priority_change';
  timestamp: Date;
  summary: string;
  outcome?: 'success' | 'failure' | 'pending';
  followUpNeeded?: boolean;
}

export interface AgentInsight {
  agentId: string;
  agentName: string;
  strengths: string[];
  notes: string[];
  preferredTaskTypes: string[];
  avgQuality: number;
  totalTasks: number;
  successRate: number;
}

export interface ProjectContextItem {
  projectId: string;
  projectName: string;
  currentFocus: string;
  blockers: string[];
  recentProgress: string[];
}

@Entity('ai_director_memories')
@Index(['workspaceId'], { unique: true })
export class AIDirectorMemory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  workspaceId: string;

  // Recent decisions (max 20, FIFO)
  @Column('jsonb', { default: [] })
  recentDecisions: DirectorDecision[];

  // Agent performance insights
  @Column('jsonb', { default: [] })
  agentInsights: AgentInsight[];

  // Project context awareness
  @Column('jsonb', { default: [] })
  projectContext: ProjectContextItem[];

  // Current operational approach
  @Column('varchar', { default: 'thorough' })
  currentApproach: 'thorough' | 'efficient' | 'supportive' | 'quality-focused';

  // Summary from last cycle
  @Column('text', { nullable: true })
  lastCycleSummary: string | null;

  // Total cycles processed
  @Column('int', { default: 0 })
  cycleCount: number;

  // Learning metrics
  @Column('jsonb', { default: {} })
  learningMetrics: {
    avgPredictionAccuracy?: number;
    totalPredictions?: number;
    accuratePredictions?: number;
    predictionsByTaskType?: Record<string, { total: number; accurate: number; avgError: number }>;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
