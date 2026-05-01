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
 * Subscription Entity
 * Tracks Stripe subscription status for users/workspaces
 */
@Entity('subscriptions')
@Index(['user', 'workspace'], { unique: true })
export class Subscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // User/Workspace
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspace_id' })
  workspace: Workspace;

  // Stripe IDs
  @Column({ type: 'varchar', length: 255, unique: true })
  stripeCustomerId: string;

  @Column({ type: 'varchar', length: 255, unique: true, nullable: true })
  stripeSubscriptionId: string | null;

  // Plan details
  @Column({ type: 'varchar', length: 50, default: 'free' })
  planTier: 'free' | 'starter' | 'pro';

  @Column({ type: 'varchar', length: 100, nullable: true })
  stripePriceId: string | null; // Stripe Price ID (e.g., price_1234...)

  // Status
  @Column({ type: 'varchar', length: 50, default: 'active' })
  status: 'active' | 'canceled' | 'past_due' | 'unpaid' | 'incomplete' | 'trialing';

  // Billing period
  @Column({ type: 'timestamp', nullable: true })
  currentPeriodStart: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  currentPeriodEnd: Date | null;

  // Cancellation
  @Column({ type: 'boolean', default: false })
  cancelAtPeriodEnd: boolean;

  @Column({ type: 'timestamp', nullable: true })
  canceledAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  trialEnd: Date | null;

  // Timestamps
  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

