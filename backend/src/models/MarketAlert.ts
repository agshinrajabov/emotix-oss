import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { MarketWatch } from './MarketWatch';
import { ValidationReport } from './ValidationReport';

export type MarketAlertType =
  | 'new_competitor'
  | 'discussion_spike'
  | 'pricing_change'
  | 'funding'
  | 'score_change'
  | 'new_launch';

export type MarketAlertSeverity = 'low' | 'medium' | 'high' | 'critical';
export type MarketAlertStatus = 'unread' | 'read' | 'dismissed';

@Entity('market_alerts')
@Index(['marketWatchId', 'status', 'createdAt'])
export class MarketAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  marketWatchId: string;

  @ManyToOne(() => MarketWatch, (watch) => watch.alerts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'marketWatchId' })
  marketWatch: MarketWatch;

  @Column('uuid')
  reportId: string;

  @ManyToOne(() => ValidationReport, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'reportId' })
  report: ValidationReport;

  @Column({ type: 'varchar', length: 30 })
  alertType: MarketAlertType;

  @Column({ type: 'varchar', length: 20 })
  severity: MarketAlertSeverity;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column('jsonb', { nullable: true })
  evidenceIds: string[] | null;

  @Column('jsonb', { nullable: true })
  previousValue: Record<string, any> | null;

  @Column('jsonb', { nullable: true })
  currentValue: Record<string, any> | null;

  @Column({ type: 'varchar', length: 20, default: 'unread' })
  status: MarketAlertStatus;

  @CreateDateColumn()
  createdAt: Date;
}
