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
import { User } from './User';
import { Workspace } from './Workspace';

/**
 * CostMetric Entity
 * Aggregated cost analytics for SuperAdmin dashboard
 */
@Entity('cost_metrics')
@Index(['metricType', 'metricDate', 'user', 'workspace'], { unique: true })
export class CostMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Aggregation level
  @Column({ type: 'varchar', length: 50 })
  metricType: 'daily' | 'weekly' | 'monthly' | 'user' | 'workspace';

  @Column({ type: 'date' })
  metricDate: Date;

  // API Type (background_agent, chat, task, etc.)
  @Column({ type: 'varchar', length: 100, nullable: true })
  apiType: string | null;

  // Optional filters
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @ManyToOne(() => Workspace, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'workspace_id' })
  workspace: Workspace | null;

  // Usage stats
  @Column({ type: 'integer', default: 0 })
  totalApiCalls: number;

  @Column({ type: 'bigint', default: 0 })
  totalTokens: number;

  @Column({ type: 'integer', default: 0 })
  totalTasks: number;

  @Column({ type: 'integer', default: 0 })
  totalChatMessages: number;

  // Cost breakdown by model
  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  gpt4oCost: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  gpt4oMiniCost: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  gpt35TurboCost: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  embeddingCost: number;

  // Total cost
  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  totalCostUsd: number;

  // Timestamps
  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

