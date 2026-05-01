import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * PromoCode Entity
 * Tracks promotional codes for subscription discounts and trial extensions.
 * Syncs with Stripe Coupons/Promotion Codes for automated billing integration.
 */
@Entity('promo_codes')
@Index(['status'])
@Index(['channel'])
@Index(['expiresAt'])
export class PromoCode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Code identifier (stored uppercase, e.g. "LAUNCH50")
  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  // Discount configuration
  @Column({ type: 'enum', enum: ['percentage', 'fixed_amount', 'trial_extension'] })
  discountType: 'percentage' | 'fixed_amount' | 'trial_extension';

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  discountValue: number;

  @Column({ type: 'enum', enum: ['once', 'repeating', 'forever'] })
  discountDuration: 'once' | 'repeating' | 'forever';

  @Column({ type: 'int', nullable: true })
  durationInMonths: number | null; // Only used when discountDuration = 'repeating'

  // Validity constraints
  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date | null; // null = never expires

  @Column({ type: 'int', nullable: true })
  maxRedemptions: number | null; // null = unlimited

  @Column({ type: 'int', default: 1 })
  maxPerUser: number;

  // Attribution
  @Column({ type: 'varchar', length: 100 })
  channel: string;

  // Plan targeting
  @Column({ type: 'jsonb', default: '["starter","pro"]' })
  applicablePlans: string[];

  // Status
  @Column({ type: 'enum', enum: ['active', 'disabled', 'expired'], default: 'active' })
  status: 'active' | 'disabled' | 'expired';

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  // Stripe integration
  @Column({ type: 'varchar', length: 255, nullable: true })
  stripeCouponId: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  stripePromotionCodeId: string | null;

  @Column({ type: 'enum', enum: ['synced', 'pending', 'failed'], default: 'synced' })
  syncStatus: 'synced' | 'pending' | 'failed';

  // Aggregate tracking
  @Column({ type: 'int', default: 0 })
  totalRedemptions: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  totalDiscountGiven: number;

  // Timestamps
  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
