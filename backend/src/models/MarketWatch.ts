import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { Project } from './Project';
import { Workspace } from './Workspace';
import { User } from './User';
import { BackgroundAgent } from './BackgroundAgent';
import { MarketAlert } from './MarketAlert';

export type MarketWatchFrequency = 'daily' | 'weekly' | 'biweekly';
export type MarketWatchStatus = 'active' | 'paused' | 'expired';

export interface MarketWatchAlertPreferences {
  email?: boolean;
  inApp?: boolean;
  alertOn?: {
    newCompetitor?: boolean;
    discussionSpike?: boolean;
    pricingChange?: boolean;
    fundingAnnouncement?: boolean;
    scoreChange?: boolean;
  };
  minimumSeverity?: 'low' | 'medium' | 'high' | 'critical';
}

@Entity('market_watches')
@Index(['workspaceId', 'status'])
@Index(['projectId'])
export class MarketWatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Project;

  @Column('uuid')
  workspaceId: string;

  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace: Workspace;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column('uuid', { nullable: true })
  backgroundAgentId: string | null;

  @ManyToOne(() => BackgroundAgent, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'backgroundAgentId' })
  backgroundAgent: BackgroundAgent | null;

  @Column({ type: 'text' })
  ideaDescription: string;

  @Column({ type: 'varchar', length: 50, default: '0 9 * * 1' })
  schedule: string;

  @Column({ type: 'varchar', length: 20, default: 'weekly' })
  frequency: MarketWatchFrequency;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: MarketWatchStatus;

  @Column({ type: 'timestamp', nullable: true })
  lastRunAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  nextRunAt: Date | null;

  @Column({ type: 'int', default: 0 })
  totalRuns: number;

  @Column('jsonb', { nullable: true })
  alertPreferences: MarketWatchAlertPreferences | null;

  @OneToMany(() => MarketAlert, (alert) => alert.marketWatch)
  alerts: MarketAlert[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
