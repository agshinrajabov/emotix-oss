import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from './User';
import { Workspace } from './Workspace';
import { Agent } from './Agent';
import { Task } from './Task';

/**
 * ApiUsageLog Entity
 * Tracks every OpenAI API call for cost monitoring and SuperAdmin analytics
 */
@Entity('api_usage_logs')
export class ApiUsageLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // User/Workspace tracking
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @ManyToOne(() => Workspace, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'workspace_id' })
  workspace: Workspace | null;

  @ManyToOne(() => Agent, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'agent_id' })
  agent: Agent | null;

  @ManyToOne(() => Task, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'task_id' })
  task: Task | null;

  // API Call details
  @Column({ type: 'varchar', length: 50 })
  apiType: 'chat' | 'embedding' | 'tool_call' | 'chat_completion' | 'agent_chat';

  @Column({ type: 'varchar', length: 100 })
  model: string; // 'gpt-4o', 'gpt-4o-mini', 'text-embedding-3-small'

  @Column({ type: 'varchar', length: 255 })
  endpoint: string; // '/chat/completions', '/embeddings'

  // Token usage
  @Column({ type: 'integer', default: 0 })
  inputTokens: number;

  @Column({ type: 'integer', default: 0 })
  outputTokens: number;

  @Column({ type: 'integer', default: 0 })
  totalTokens: number;

  // Cost calculation (in USD)
  @Column({ type: 'decimal', precision: 10, scale: 6, default: 0 })
  inputCost: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 0 })
  outputCost: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 0 })
  totalCost: number;

  // Request metadata
  @Column({ type: 'jsonb', nullable: true })
  requestData: any;

  @Column({ type: 'jsonb', nullable: true })
  responseData: any;

  @Column({ type: 'integer', nullable: true })
  executionTimeMs: number;

  // Status
  @Column({ type: 'varchar', length: 50, default: 'success' })
  status: 'success' | 'error' | 'rate_limited';

  @Column({ type: 'text', nullable: true })
  errorMessage: string | null;

  // Timestamps
  @CreateDateColumn()
  createdAt: Date;
}

