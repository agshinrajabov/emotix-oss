import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Workspace } from './Workspace';
import { User } from './User';

/**
 * CostEntry Entity
 * Individual cost tracking for every OpenAI API call
 * Used for detailed cost analytics and background agent monitoring
 */
@Entity('cost_entries')
@Index(['workspaceId', 'timestamp'])
@Index(['serviceType', 'timestamp'])
@Index(['timestamp'])
export class CostEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  workspaceId: string | null;

  @ManyToOne(() => Workspace, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'workspaceId' })
  workspace: Workspace | null;

  @Column({ type: 'uuid', nullable: true })
  userId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'userId' })
  user: User | null;

  @Column({
    type: 'enum',
    enum: ['task', 'chat', 'background_agent', 'research', 'deliverable'],
  })
  serviceType: 'task' | 'chat' | 'background_agent' | 'research' | 'deliverable';

  @Column({ type: 'varchar', length: 50 })
  model: string;

  @Column({ type: 'integer', default: 0 })
  tokensUsed: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 0 })
  costUSD: number;

  /**
   * Additional metadata
   * - For background_agent: { agentId, agentType }
   * - For task: { taskId, projectId }
   * - For chat: { agentId, conversationId }
   */
  @Column('jsonb', { nullable: true })
  metadata: {
    agentId?: string;
    agentType?: string;
    taskId?: string;
    projectId?: string;
    conversationId?: string;
    [key: string]: any;
  } | null;

  @CreateDateColumn()
  timestamp: Date;
}

