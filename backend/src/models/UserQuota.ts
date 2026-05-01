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
 * UserQuota Entity
 * Tracks current usage for a user/workspace in the current billing period
 */
@Entity('user_quotas')
@Index(['user', 'workspace', 'periodStart'], { unique: true })
export class UserQuota {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // User/Workspace
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspace_id' })
  workspace: Workspace;

  // Current period (resets monthly)
  @Column({ type: 'timestamp' })
  periodStart: Date;

  @Column({ type: 'timestamp' })
  periodEnd: Date;

  // Usage counters
  @Column({ type: 'integer', default: 0 })
  tasksUsed: number;

  @Column({ type: 'bigint', default: 0 })
  tokensUsed: number;

  @Column({ type: 'integer', default: 0 })
  chatMessagesUsed: number;

  @Column({ type: 'integer', default: 0 })
  apiCallsUsed: number;

  @Column({ type: 'integer', default: 0 })
  agentsCreated: number;

  @Column({ type: 'integer', default: 0 })
  projectsCreated: number;

  // 💰 Task Weight tracking (NEW!)
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  taskWeightUsed: number;

  // Cost tracking (for SuperAdmin)
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  totalCostUsd: number;

  // Timestamps
  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

