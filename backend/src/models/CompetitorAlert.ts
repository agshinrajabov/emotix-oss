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
import { Project } from './Project';

export type CompetitorAlertChangeType =
  | 'pricing_change'
  | 'new_feature'
  | 'funding_round'
  | 'acquisition'
  | 'partnership'
  | 'leadership_change'
  | 'product_launch'
  | 'market_expansion'
  | 'other';

export type CompetitorAlertSignificance = 'critical' | 'high' | 'medium' | 'low';

export type CompetitorAlertStatus = 'new' | 'viewed' | 'acknowledged' | 'dismissed';

@Entity('competitor_alerts')
@Index(['projectId', 'detectedAt'])
export class CompetitorAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Project;

  @Column('uuid', { nullable: true })
  pulseId: string | null;

  @Column({ type: 'varchar', nullable: true })
  pulseInsightId: string | null;

  @Column({ type: 'varchar', length: 255 })
  competitorName: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  competitorUrl: string | null;

  @Column({ type: 'varchar', length: 50 })
  changeType: CompetitorAlertChangeType;

  @Column({ type: 'varchar', length: 20 })
  @Index()
  significance: CompetitorAlertSignificance;

  @Column({ type: 'text' })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', length: 2048, nullable: true })
  sourceUrl: string | null;

  @Column('jsonb', { nullable: true })
  additionalSources: string[] | null;

  @Column({ type: 'varchar', length: 20, default: 'new' })
  @Index()
  status: CompetitorAlertStatus;

  @Column({ type: 'timestamp' })
  detectedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  viewedAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  acknowledgedAt: Date | null;

  @Column('jsonb', { nullable: true })
  aiMetadata: {
    modelUsed?: string;
    confidence?: number;
    rawSource?: string;
  } | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
