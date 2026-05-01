import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { Workspace } from './Workspace';
import { AutonomousCycle } from './AutonomousCycle';

/**
 * ✅ AUTONOMOUS AUDIT LOG
 * Tracks granular decisions, analysis steps, and reasoning within autonomous cycles.
 * Professional-grade observability for Lead SE standards.
 */

export type AuditLogLevel = 'info' | 'warn' | 'error' | 'success' | 'debug';

@Entity('autonomous_audit_logs')
@Index(['workspaceId'])
@Index(['createdAt'])
export class AutonomousAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Workspace)
  @JoinColumn({ name: 'workspaceId' })
  workspace: Workspace;

  @Column('uuid')
  workspaceId: string;

  @ManyToOne(() => AutonomousCycle, { nullable: true })
  @JoinColumn({ name: 'cycleId' })
  cycle: AutonomousCycle | null;

  @Column('uuid', { nullable: true })
  cycleId: string | null;

  @Column('varchar')
  event: string; // e.g., 'health_analysis_started', 'task_suggestion_created', 'budget_check_passed'

  @Column({
    type: 'enum',
    enum: ['info', 'warn', 'error', 'success', 'debug'],
    default: 'info'
  })
  level: AuditLogLevel;

  @Column('text')
  message: string;

  @Column('jsonb', { nullable: true })
  data: any | null; // Detailed metadata (e.g., scores, identified gaps, prompt summaries)

  @Column('text', { nullable: true })
  reasoning: string | null; // AI's chain-of-thought for this specific event

  @CreateDateColumn()
  createdAt: Date;
}
