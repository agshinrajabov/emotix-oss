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

/**
 * CreditTopUp Entity
 * Tracks individual top-up credit purchases with independent expiry dates.
 * Credits are consumed FIFO (oldest purchaseDate first).
 */
@Entity('credit_top_ups')
@Index(['userId', 'expired', 'purchaseDate'])
export class CreditTopUp {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @Column('int')
  purchasedAmount: number;

  @Column('int')
  remainingAmount: number;

  @Column('decimal', { precision: 8, scale: 2 })
  priceUsd: number;

  @Column({ type: 'varchar', length: 255, unique: true })
  stripePaymentIntentId: string;

  @Column('timestamp')
  purchaseDate: Date;

  @Column('timestamp')
  expiryDate: Date;

  @Column('boolean', { default: false })
  expired: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
