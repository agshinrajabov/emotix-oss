import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ValidationReport } from './ValidationReport';

export type EvidenceSourceCategory =
  | 'reddit'
  | 'hackernews'
  | 'producthunt'
  | 'g2'
  | 'capterra'
  | 'appstore'
  | 'playstore'
  | 'crunchbase'
  | 'twitter'
  | 'other';

export type EvidenceSentiment = 'positive' | 'negative' | 'neutral' | 'mixed';

export type EvidenceType =
  | 'complaint'
  | 'review'
  | 'discussion'
  | 'competitor'
  | 'pricing'
  | 'funding'
  | 'launch'
  | 'trend';

@Entity('evidence_items')
@Index(['reportId'])
@Index(['sourceCategory', 'reportId'])
export class EvidenceItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  reportId: string;

  @ManyToOne(() => ValidationReport, (report) => report.evidenceItems, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'reportId' })
  report: ValidationReport;

  @Column({ type: 'varchar', length: 50 })
  sourceCategory: EvidenceSourceCategory;

  @Column({ type: 'text' })
  sourceUrl: string;

  @Column({ type: 'varchar', length: 500 })
  sourceTitle: string;

  @Column({ type: 'text' })
  snippet: string;

  @Column({ type: 'timestamp', nullable: true })
  publishedAt: Date | null;

  @Column({ type: 'varchar', length: 20 })
  sentiment: EvidenceSentiment;

  @Column({ type: 'decimal', precision: 3, scale: 2 })
  relevanceScore: number;

  @Column({ type: 'varchar', length: 30 })
  evidenceType: EvidenceType;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any> | null;

  @CreateDateColumn()
  createdAt: Date;
}
