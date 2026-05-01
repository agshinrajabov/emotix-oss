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

export type AdminAction =
  | 'user_deleted'
  | 'user_restored'
  | 'user_permanently_deleted'
  | 'user_banned'
  | 'user_unbanned'
  | 'user_plan_updated'
  | 'user_quota_updated'
  | 'user_status_updated'
  | 'workspace_deleted'
  | 'project_deleted'
  | 'task_deleted'
  | 'deliverable_deleted'
  | 'credit_adjusted'
  | 'workflow_force_stopped'
  | 'integration_revoked'
  | 'settings_changed'
  | 'invitation_sent'
  | 'invitation_bulk_sent'
  | 'invitation_resent'
  | 'invitation_revoked'
  | 'verification_code_resent';

@Entity('admin_audit_logs')
@Index(['adminId'])
@Index(['action'])
@Index(['createdAt'])
export class AdminAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Admin who performed the action
  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'admin_id' })
  admin: User;

  @Column('uuid')
  adminId: string;

  // Action performed
  @Column({
    type: 'enum',
    enum: [
      'user_deleted',
      'user_restored',
      'user_permanently_deleted',
      'user_banned',
      'user_unbanned',
      'user_plan_updated',
      'user_quota_updated',
      'user_status_updated',
      'workspace_deleted',
      'project_deleted',
      'task_deleted',
      'deliverable_deleted',
      'credit_adjusted',
      'workflow_force_stopped',
      'integration_revoked',
      'settings_changed',
      'invitation_sent',
      'invitation_bulk_sent',
      'invitation_resent',
      'invitation_revoked',
      'verification_code_resent',
    ],
  })
  action: AdminAction;

  // Target of the action (user ID, workspace ID, etc.)
  @Column('varchar', { nullable: true })
  targetId: string | null;

  @Column('varchar', { nullable: true })
  targetType: string | null; // 'user', 'workspace', 'project', etc.

  @Column('varchar', { nullable: true })
  targetName: string | null; // Email, workspace name, etc. for easy reference

  // Details of the change
  @Column('jsonb', { nullable: true })
  before: any; // State before the action (e.g., old plan, old quota)

  @Column('jsonb', { nullable: true })
  after: any; // State after the action (e.g., new plan, new quota)

  @Column('jsonb', { nullable: true })
  metadata: any; // Additional context (reason, notes, etc.)

  // Request context
  @Column('varchar', { nullable: true })
  ip: string | null;

  @Column('text', { nullable: true })
  userAgent: string | null;

  // Result
  @Column('boolean', { default: true })
  success: boolean;

  @Column('text', { nullable: true })
  errorMessage: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
