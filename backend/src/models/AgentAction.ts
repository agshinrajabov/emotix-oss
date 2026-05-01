import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Agent } from './Agent';
import { Workspace } from './Workspace';
import { Project } from './Project';
import { Task } from './Task';

/**
 * AgentAction - Tracks all actions performed by agents
 * Used for analytics, monitoring, and debugging
 */
@Entity('agent_actions')
export class AgentAction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Agent)
  @JoinColumn({ name: 'agentId' })
  agent: Agent;

  @ManyToOne(() => Workspace)
  @JoinColumn({ name: 'workspaceId' })
  workspace: Workspace;

  @ManyToOne(() => Project, { nullable: true })
  @JoinColumn({ name: 'projectId' })
  project: Project | null;

  @ManyToOne(() => Task, { nullable: true })
  @JoinColumn({ name: 'taskId' })
  task: Task | null;

  @Column("varchar")
  actionType: string; // 'research', 'design', 'communicate', 'decide', 'approve'

  @Column("varchar", { nullable: true })
  actionName: string | null;

  // Action Data
  @Column('jsonb', { nullable: true })
  inputData: any | null;

  @Column('jsonb', { nullable: true })
  outputData: any | null;

  // Performance Metrics
  @Column("integer", { nullable: true })
  durationMs: number | null;

  @Column("integer", { nullable: true })
  tokensUsed: number | null;

  @Column('decimal', { precision: 10, scale: 4, nullable: true })
  cost: number | null;

  // Status
  @Column('varchar', { default: 'started' })
  status: string; // 'started', 'completed', 'failed'

  @Column('text', { nullable: true })
  errorMessage: string | null;

  @CreateDateColumn()
  createdAt: Date;
}

