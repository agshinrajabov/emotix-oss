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

/**
 * UserCredits Entity
 * Single credit pool per user (no workspace scoping).
 * Integer-based message-level credits (1/2/3 per message).
 */
@Entity('user_credits')
@Index(['userId'], { unique: true })
export class UserCredits {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  // Credit balances (integers)
  @Column('int', { default: 0 })
  balance: number;

  @Column('int', { default: 0 })
  subscriptionCredits: number;

  @Column('int', { default: 0 })
  rolloverCredits: number;

  @Column('int', { default: 0 })
  bonusCredits: number;

  // Daily bonus tracking
  @Column('int', { default: 0 })
  dailyBonusRemaining: number;

  @Column('timestamp', { nullable: true })
  dailyBonusLastReset: Date | null;

  // Plan tier (denormalized for fast access)
  @Column({ type: 'varchar', length: 20, default: 'free' })
  planTier: 'free' | 'starter' | 'pro';

  // Usage tracking
  @Column('int', { default: 0 })
  totalCreditsUsed: number;

  @Column('int', { default: 0 })
  currentPeriodUsage: number;

  // Auto-refill settings
  @Column('boolean', { default: false })
  autoRefillEnabled: boolean;

  @Column('int', { nullable: true })
  autoRefillThreshold: number | null;

  @Column('int', { nullable: true })
  autoRefillAmount: number | null;

  @Column('varchar', { length: 50, nullable: true })
  autoRefillPackageId: string | null;

  // Period tracking
  @Column('timestamp', { nullable: true })
  currentPeriodStart: Date | null;

  @Column('timestamp', { nullable: true })
  currentPeriodEnd: Date | null;

  @Column('timestamp', { nullable: true })
  lastCreditAddition: Date | null;

  @Column('timestamp', { nullable: true })
  lastCreditUsage: Date | null;

  // Low balance notification
  @Column('boolean', { default: false })
  lowBalanceNotified: boolean;

  @Column('int', { default: 10 })
  lowBalanceThreshold: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
