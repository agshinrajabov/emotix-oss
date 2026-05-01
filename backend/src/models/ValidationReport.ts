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
import { EvidenceItem } from './EvidenceItem';

export type ValidationReportStatus = 'pending' | 'running' | 'completed' | 'failed' | 'partial';
export type ValidationLabel = 'Weak' | 'Moderate' | 'Promising' | 'Strong' | 'Saturated' | 'Crowded' | 'Open' | 'Blue Ocean';

export interface ValidationDimensionScore {
  score: number;
  label: ValidationLabel;
  justification: string;
  evidenceIds: string[];
}

export interface ValidationScores {
  demandStrength: ValidationDimensionScore;
  competitionDensity: ValidationDimensionScore;
  willingnessToPay: ValidationDimensionScore;
  marketTiming: ValidationDimensionScore;
  accessibility: ValidationDimensionScore;
}

export interface ValidationRecommendation {
  type: 'opportunity' | 'warning' | 'pivot' | 'next_step';
  title: string;
  body: string;
  evidenceIds: string[];
  priority: 'high' | 'medium' | 'low';
}

export interface EvidenceStats {
  totalResults: number;
  bySource: Record<string, number>;
  sourcesSearched: number;
  sourcesWithResults: number;
}

@Entity('validation_reports')
@Index(['projectId', 'createdAt'])
@Index(['workspaceId', 'createdAt'])
export class ValidationReport {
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

  @Column({ type: 'text' })
  ideaDescription: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'pending',
  })
  status: ValidationReportStatus;

  @Column({ type: 'decimal', precision: 3, scale: 1, nullable: true })
  overallScore: number | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  overallLabel: ValidationLabel | null;

  @Column('jsonb', { nullable: true })
  scores: ValidationScores | null;

  @Column('jsonb', { nullable: true })
  recommendations: ValidationRecommendation[] | null;

  @Column('jsonb', { nullable: true })
  evidenceStats: EvidenceStats | null;

  @Column('jsonb', { nullable: true })
  searchQueries: string[] | null;

  @Column({ type: 'int', nullable: true })
  executionTimeMs: number | null;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column('uuid', { nullable: true })
  parentReportId: string | null;

  @ManyToOne(() => ValidationReport, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'parentReportId' })
  parentReport: ValidationReport | null;

  @OneToMany(() => EvidenceItem, (item) => item.report)
  evidenceItems: EvidenceItem[];

  @Column({ type: 'varchar', length: 100, nullable: true })
  shareToken: string | null;

  /** Re-validation fields (054-founder-lifecycle-platform) */
  @Column({ type: 'boolean', default: false })
  isRevalidation: boolean;

  @Column('jsonb', { nullable: true })
  analyticsSnapshot: {
    period?: string;
    sessions?: number;
    users?: number;
    bounceRate?: number;
    avgSessionDuration?: string;
    signups?: number;
    revenue?: number;
    topPages?: string[];
    trafficSources?: Record<string, number>;
  } | null;

  @Column({ type: 'decimal', precision: 3, scale: 1, nullable: true })
  previousScore: number | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
