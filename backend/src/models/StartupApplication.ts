import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export type ApplicationStatus = 'pending' | 'approved' | 'rejected';
export type CreditGrantStatus = 'not_applicable' | 'pending' | 'granted';
export type StartupStage = 'idea' | 'pre_seed' | 'seed' | 'series_a';
export type TeamSize = '1_2' | '3_5' | '6_10' | '10_plus';
export type ReferralSource =
  | 'google'
  | 'twitter_x'
  | 'linkedin'
  | 'friend'
  | 'producthunt'
  | 'newsletter'
  | 'youtube'
  | 'other';
export type StartupIndustry =
  | 'saas'
  | 'fintech'
  | 'healthtech'
  | 'edtech'
  | 'ecommerce'
  | 'developer_tools'
  | 'ai_ml'
  | 'consumer'
  | 'media_content'
  | 'climate'
  | 'logistics'
  | 'other';

@Entity('startup_applications')
@Index(['status'])
export class StartupApplication {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // ─── Step 1: Identity ───────────────────────────────────────────────────────

  @Column({ type: 'varchar' })
  founderName!: string;

  @Column({ type: 'varchar', unique: true })
  email!: string;

  // ─── Step 2: Startup Info ───────────────────────────────────────────────────

  @Column({ type: 'varchar' })
  startupName!: string;

  @Column({ type: 'varchar', nullable: true })
  websiteUrl!: string | null;

  @Column({ type: 'varchar' })
  stage!: StartupStage;

  @Column({ type: 'varchar' })
  industry!: StartupIndustry;

  @Column({ type: 'varchar' })
  teamSize!: TeamSize;

  // ─── Step 3: Description ────────────────────────────────────────────────────

  @Column({ type: 'text' })
  description!: string;

  @Column({ type: 'text' })
  challenge!: string;

  @Column({ type: 'varchar' })
  referralSource!: ReferralSource;

  // ─── Status & Review ────────────────────────────────────────────────────────

  @Column({ type: 'varchar', default: 'pending' })
  status!: ApplicationStatus;

  @Column({ type: 'varchar', default: 'not_applicable' })
  creditGrantStatus!: CreditGrantStatus;

  @Column({ type: 'varchar', nullable: true })
  rejectionReason!: string | null;

  @Column({ type: 'varchar', nullable: true })
  reviewedByAdminId!: string | null;

  @Column({ type: 'varchar', nullable: true })
  reviewedByAdminName!: string | null;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt!: Date | null;

  // ─── Linked User ─────────────────────────────────────────────────────────────

  @Column({ type: 'varchar', nullable: true })
  linkedUserId!: string | null;

  // ─── Undo Window ─────────────────────────────────────────────────────────────

  @Column({ type: 'varchar', nullable: true })
  pendingEmailJobId!: string | null;

  @Column({ type: 'timestamp', nullable: true })
  approvedAt!: Date | null;

  // ─── Bot Protection ──────────────────────────────────────────────────────────

  @Column({ type: 'varchar', nullable: true })
  submissionIp!: string | null;

  // ─── Timestamps ──────────────────────────────────────────────────────────────

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
