import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

export type SecurityEvent = 'registration_blocked' | 'login_blocked' | 'suspicious_activity';
export type BlockReason = 'honeypot' | 'pow_failed' | 'too_fast' | 'invalid_challenge' | 'multiple_accounts';

@Entity('security_audits')
export class SecurityAudit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'enum',
    enum: ['registration_blocked', 'login_blocked', 'suspicious_activity'],
  })
  event: SecurityEvent;

  @Column({
    type: 'enum',
    enum: ['honeypot', 'pow_failed', 'too_fast', 'invalid_challenge', 'multiple_accounts'],
    nullable: true
  })
  reason: BlockReason;

  @Column('varchar', { nullable: true })
  ip: string | null;

  @Column('varchar', { nullable: true })
  email: string | null;

  @Column('jsonb', { nullable: true })
  details: any;

  @Column('varchar', { nullable: true })
  userAgent: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
