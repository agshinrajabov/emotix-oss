import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Project } from './Project';
import { WorkflowTemplate } from './WorkflowTemplate';

/**
 * Possible states for a workflow execution
 */
export type WorkflowStatus = 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'stopped';

/**
 * State of an individual node within the execution
 */
export interface NodeExecutionState {
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped' | 'waiting';
  taskId?: string;
  agentId?: string;
  deliverables?: string[]; // Deliverable IDs
  startedAt?: string;
  completedAt?: string;
  error?: string;
  retryCount?: number;
  output?: any;
  humanReview?: string;
}

/**
 * Context passed between nodes
 */
export interface WorkflowContext {
  // Accumulated deliverables from all completed nodes
  deliverables: {
    nodeId: string;
    deliverableId: string;
    type: string;
    title: string;
    summary?: string;
    keyInsights?: string[];
    recommendations?: string[];
  }[];

  // Accumulated project knowledge
  projectKnowledge: {
    userInsights: string[];
    designDecisions: string[];
    constraints: string[];
    goals: string[];
    completedInsights?: Array<{
      toolName: string;
      nodeId?: string;
      completedAt: string;
      summary: string;
      keyFindings: string[];
      recommendations: string[];
    }>;
  };

  // Human feedback from checkpoints
  humanFeedback: {
    nodeId: string;
    feedback: string;
    createdAt: string;
  }[];

  // Human reviews on specific nodes (different from checkpoints)
  humanReviews: {
    nodeId: string;
    agentRole: string;
    review: string;
    timestamp: string;
  }[];

  // Custom variables set during execution
  variables: Record<string, any>;
}

/**
 * WorkflowExecution
 * 
 * A running instance of a workflow template.
 * Tracks the state of each node and accumulated context.
 */
@Entity('workflow_executions')
export class WorkflowExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Project;

  @Column('uuid')
  projectId: string;

  @ManyToOne(() => WorkflowTemplate, { nullable: true })
  @JoinColumn({ name: 'templateId' })
  template: WorkflowTemplate | null;

  @Column('uuid', { nullable: true })
  templateId: string | null;

  @Column('varchar', { length: 20, default: 'pending' })
  status: WorkflowStatus;

  /**
   * Snapshot of nodes at execution start
   * (so template changes don't affect running executions)
   */
  @Column('jsonb')
  nodes: any[];

  /**
   * Snapshot of edges at execution start
   */
  @Column('jsonb')
  edges: any[];

  /**
   * Current state of each node
   * Key: node ID, Value: NodeExecutionState
   */
  @Column('jsonb', { default: {} })
  nodeStates: Record<string, NodeExecutionState>;

  /**
   * Accumulated context from all completed nodes
   */
  @Column('jsonb', { default: {} })
  context: WorkflowContext;

  /**
   * Currently active node ID(s) - can be multiple if parallel execution
   */
  @Column('simple-array', { nullable: true })
  activeNodeIds: string[];

  /**
   * If paused, which node triggered the pause
   */
  @Column('varchar', { nullable: true })
  pausedAtNodeId: string | null;

  /**
   * Reason for pause (if paused)
   */
  @Column('text', { nullable: true })
  pauseReason: string | null;

  /**
   * Execution statistics
   */
  @Column('jsonb', { default: {} })
  stats: {
    totalNodes?: number;
    completedNodes?: number;
    failedNodes?: number;
    totalDuration?: number; // milliseconds
    tokensUsed?: number;
    estimatedCost?: number;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column('timestamp', { nullable: true })
  startedAt: Date | null;

  @Column('timestamp', { nullable: true })
  completedAt: Date | null;

  /**
   * Who started this execution
   */
  @Column('uuid', { nullable: true })
  startedByUserId: string | null;
}
