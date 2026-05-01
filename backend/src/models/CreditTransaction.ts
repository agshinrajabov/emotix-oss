import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from './User';
import { Workspace } from './Workspace';

/**
 * Credit Transaction Types
 */
export type CreditTransactionType = 
  | 'subscription_allocation'  // Monthly credits from subscription
  | 'purchase'                 // One-time credit purchase
  | 'usage'                    // Credit consumption (negative)
  | 'refund'                   // Credit refund
  | 'bonus'                    // Promotional bonus
  | 'rollover'                 // Credits rolled from previous period
  | 'expiry'                   // Credits expired (negative)
  | 'rollover_expiry'          // Rollover credits expired (negative)
  | 'plan_downgrade'           // Credits adjusted on plan downgrade
  | 'adjustment'               // Manual admin adjustment
  | 'auto_refill';             // Automatic refill purchase

/**
 * CreditTransaction Entity
 * Immutable log of all credit movements
 * 
 * This provides:
 * - Full audit trail
 * - Usage analytics
 * - Dispute resolution
 * - Cost tracking per task
 */
@Entity('credit_transactions')
@Index(['userId'])
@Index(['workspaceId'])
@Index(['createdAt'])
@Index(['type'])
@Index(['stripePaymentIntentId'])
export class CreditTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // User/Workspace association
  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column({ type: 'uuid', name: 'user_id', nullable: true })
  userId: string | null;

  @ManyToOne(() => Workspace, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'workspace_id' })
  workspace: Workspace | null;

  @Column({ type: 'uuid', name: 'workspace_id', nullable: true })
  workspaceId: string | null;

  // Transaction type
  @Column({
    type: 'varchar',
    length: 50,
  })
  type: CreditTransactionType;

  // Amount (positive for additions, negative for deductions)
  @Column('decimal', { precision: 12, scale: 4 })
  amount: number;

  // Balance after this transaction
  @Column('decimal', { precision: 12, scale: 4 })
  balanceAfter: number;

  // Human-readable description
  @Column('text')
  description: string;

  // Related entities (for tracking what used the credits)
  @Column({ type: 'uuid', nullable: true })
  taskId: string | null;

  @Column({ type: 'uuid', nullable: true })
  agentId: string | null;

  @Column({ type: 'uuid', nullable: true })
  deliverableId: string | null;

  // For purchases
  @Column({ type: 'varchar', length: 255, nullable: true })
  stripePaymentIntentId: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  packageId: string | null;

  @Column('decimal', { precision: 10, scale: 2, nullable: true })
  amountPaidUsd: number | null;

  // Detailed metadata
  @Column('jsonb', { nullable: true })
  metadata: {
    // For usage transactions
    model?: string;              // AI model used
    tokensUsed?: number;         // Tokens consumed
    toolName?: string;           // Tool that was executed
    taskTitle?: string;          // Task title for reference
    
    // For purchases
    packageName?: string;
    bonusCredits?: number;
    discountPercent?: number;
    
    // For subscriptions
    planTier?: string;
    billingPeriod?: string;
    
    // For adjustments
    adjustedBy?: string;         // Admin who made adjustment
    reason?: string;             // Reason for adjustment
    
    // For top-up expiry
    topUpId?: string;
    purchaseDate?: string;

    // General
    source?: string;             // Where the transaction originated
    ipAddress?: string;
  } | null;

  // Timestamps
  @CreateDateColumn()
  createdAt: Date;
}

