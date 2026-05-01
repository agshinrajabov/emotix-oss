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

export type InvitationStatus = 'pending' | 'accepted' | 'verified' | 'expired' | 'revoked';

@Entity('invitations')
@Index(['token'], { unique: true })
export class Invitation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('varchar')
  email: string;

  @Column('varchar', { name: 'company_name', nullable: true })
  companyName: string | null;

  @Column('text', { name: 'personal_note', nullable: true })
  personalNote: string | null;

  @Column('decimal', { name: 'initial_credits', precision: 12, scale: 2 })
  initialCredits: number;

  @Column('varchar')
  token: string; // SHA-256 hash of raw token

  @Column('timestamp', { name: 'expires_at' })
  expiresAt: Date;

  @Column({
    type: 'enum',
    enum: ['pending', 'accepted', 'verified', 'expired', 'revoked'],
    default: 'pending',
  })
  status: InvitationStatus;

  // Verification code (6-digit, SHA-256 hashed)
  @Column('varchar', { name: 'verification_code', nullable: true })
  verificationCode: string | null;

  @Column('timestamp', { name: 'verification_code_expires_at', nullable: true })
  verificationCodeExpiresAt: Date | null;

  @Column('int', { name: 'verification_attempts', default: 0 })
  verificationAttempts: number;

  // Resend tracking
  @Column('int', { name: 'invite_resend_count', default: 0 })
  inviteResendCount: number;

  @Column('timestamp', { name: 'last_invite_resend_at', nullable: true })
  lastInviteResendAt: Date | null;

  @Column('int', { name: 'code_resend_count', default: 0 })
  codeResendCount: number;

  @Column('timestamp', { name: 'last_code_resend_at', nullable: true })
  lastCodeResendAt: Date | null;

  // Relations
  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'invited_by_id' })
  invitedBy: User;

  @Column('uuid', { name: 'invited_by_id' })
  invitedById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'accepted_by_id' })
  acceptedBy: User | null;

  @Column('uuid', { name: 'accepted_by_id', nullable: true })
  acceptedById: string | null;

  // Timestamps
  @Column('timestamp', { name: 'accepted_at', nullable: true })
  acceptedAt: Date | null;

  @Column('timestamp', { name: 'verified_at', nullable: true })
  verifiedAt: Date | null;

  @Column('timestamp', { name: 'revoked_at', nullable: true })
  revokedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
