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
import { Project } from './Project';

export type EmailSequenceType = 'post_validation' | 're_engagement' | 'weekly_digest';

export type EmailSequenceStatus = 'active' | 'paused' | 'completed' | 'opted_out' | 'cancelled';

export interface EmailSequenceStepHistory {
  step: number;
  sentAt: string;
  openedAt: string | null;
  clickedAt: string | null;
  bouncedAt: string | null;
  emailSubject: string;
}

export interface EmailSequenceEngagementStats {
  sent: number;
  opened: number;
  clicked: number;
  bounced: number;
}

@Entity('email_sequences')
@Index(['userId', 'projectId', 'sequenceType'], { unique: true })
export class EmailSequence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index()
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column('uuid')
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Project;

  @Column({ type: 'varchar', length: 30 })
  sequenceType: EmailSequenceType;

  @Column({ type: 'int', default: 0 })
  currentStep: number;

  @Column({ type: 'int', default: 4 })
  totalSteps: number;

  @Column({ type: 'timestamp', nullable: true })
  nextScheduledSendAt: Date | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  @Index()
  status: EmailSequenceStatus;

  @Column('jsonb', { default: [] })
  stepHistory: EmailSequenceStepHistory[];

  @Column('jsonb', { default: { sent: 0, opened: 0, clicked: 0, bounced: 0 } })
  engagementStats: EmailSequenceEngagementStats;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  optedOutAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
