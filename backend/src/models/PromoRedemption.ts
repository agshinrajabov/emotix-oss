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
import { PromoCode } from './PromoCode';

/**
 * PromoRedemption Entity
 * Records each instance of a user redeeming a promo code.
 * Tracks the exact discount applied and links to the resulting Stripe subscription.
 */
@Entity('promo_redemptions')
@Index(['promoCodeId'])
@Index(['userId'])
@Index(['redeemedAt'])
@Index(['promoCodeId', 'userId', 'stripeSubscriptionId'], { unique: true })
export class PromoRedemption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Promo code reference
  @ManyToOne(() => PromoCode, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'promo_code_id' })
  promoCode: PromoCode;

  @Column({ type: 'uuid', name: 'promo_code_id' })
  promoCodeId: string;

  // User reference
  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  // Subscription context
  @Column({ type: 'varchar', length: 50 })
  planTier: string;

  @Column({ type: 'varchar', length: 20 })
  billingPeriod: string;

  // Price breakdown
  @Column({ type: 'decimal', precision: 10, scale: 2 })
  originalPrice: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  discountAmount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  finalPrice: number;

  // Stripe references
  @Column({ type: 'varchar', length: 255, nullable: true })
  stripeSubscriptionId: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  stripeCheckoutSessionId: string | null;

  // Timestamp
  @CreateDateColumn()
  redeemedAt: Date;
}
