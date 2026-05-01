import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  OneToMany,
} from 'typeorm';
import { Workspace } from './Workspace';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('varchar', { unique: true })
  email: string;

  @Column("varchar", { nullable: true, select: false })
  password: string | null; // Hashed with bcrypt (nullable for passwordless auth)

  @Column("varchar")
  name: string;

  @Column("varchar", { nullable: true })
  avatar: string | null;

  @Column("varchar", { nullable: true })
  phone: string | null;

  @Column("varchar", { nullable: true })
  location: string | null;

  @Column("varchar", { nullable: true })
  timezone: string | null;

  @Column("text", { nullable: true })
  bio: string | null;

  @Column('jsonb', { nullable: true })
  notificationPreferences: {
    email: {
      agentActivities: boolean;
      taskCompletions: boolean;
      approvalRequests: boolean;
      projectUpdates: boolean;
      weeklySummary: boolean;
      billingAlerts: boolean;
    };
    inApp: {
      realTimeAlerts: boolean;
      agentMessages: boolean;
      systemUpdates: boolean;
    };
    quietHours: {
      enabled: boolean;
      start: string;
      end: string;
    };
  } | null;

  @Column('boolean', { default: false })
  emailVerified: boolean;

  @Column('varchar', { nullable: true })
  verificationToken: string | null;

  @Column('timestamp', { nullable: true })
  verificationTokenExpiry: Date | null;

  @Column('varchar', { nullable: true, unique: true })
  googleId: string | null; // Google OAuth ID

  // Password Reset Tokens
  @Column('varchar', { nullable: true })
  resetPasswordToken: string | null;

  @Column('timestamp', { nullable: true })
  resetPasswordExpiry: Date | null;

  // Magic Link Token
  @Column('varchar', { nullable: true })
  magicLinkToken: string | null;

  @Column('timestamp', { nullable: true })
  magicLinkExpiry: Date | null;

  // Refresh Token for JWT
  @Column('varchar', { nullable: true })
  refreshToken: string | null;

  // Account Security
  @Column('int', { default: 0 })
  loginAttempts: number;

  @Column('timestamp', { nullable: true })
  lockedUntil: Date | null;

  @Column('timestamp', { nullable: true })
  lastLoginAt: Date | null;

  @Column('varchar', { nullable: true })
  lastLoginIp: string | null;

  // Re-engagement email tracking
  @Column('timestamp', { nullable: true })
  lastReengagementEmail: Date | null;

  // Terms and Privacy Policy
  @Column('boolean', { default: false })
  termsAccepted: boolean;

  @Column('timestamp', { nullable: true })
  termsAcceptedAt: Date | null;

  @OneToMany(() => Workspace, (workspace) => workspace.owner)
  workspaces: Workspace[];

  @Column('boolean', { default: true })
  isActive: boolean;

  @Column('boolean', { default: false })
  isSuperAdmin: boolean;

  // 🛡️ FRAUD DETECTION FIELDS
  @Column('jsonb', { nullable: true, default: [] })
  ipHistory: string[]; // Array of IPs used during login/register

  @Column('jsonb', { nullable: true, default: [] })
  deviceFingerprints: {
    hash: string;
    firstSeen: Date;
    lastSeen: Date;
    userAgent: string;
  }[];

  @Column('int', { default: 0 })
  fraudScore: number; // 0-100, higher = more suspicious

  @Column('jsonb', { nullable: true })
  fraudFlags: {
    type: 'multiple_accounts' | 'suspicious_ip' | 'vpn_detected' | 'rapid_signup';
    detectedAt: Date;
    details: string;
    resolved: boolean;
  }[] | null;

  @Column('varchar', { nullable: true })
  registrationIp: string | null; // IP at signup

  @Column('varchar', { nullable: true })
  registrationFingerprint: string | null; // Device fingerprint at signup

  // Onboarding State
  @Column('jsonb', { nullable: true })
  onboardingState: {
    completed: boolean;
    currentStep: 'workspace' | 'agent' | 'project' | 'completed';
    completedSteps: {
      workspace: boolean;
      agent: boolean;
      project: boolean;
    };
    skipped: boolean;
    startedAt: Date;
    completedAt?: Date;
  } | null;

  // Email opt-out preferences (005-retention-engine)
  @Column('boolean', { default: false })
  emailSequenceOptOut: boolean;

  @Column('boolean', { default: false })
  weeklyDigestOptOut: boolean;

  @Column('boolean', { default: false })
  competitorAlertsOptOut: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Soft Delete
  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date | null;
}

