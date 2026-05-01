import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Project } from './Project';

export type ValidationIterationStatus = 'running' | 'completed' | 'failed' | 'partial';

export interface ValidationIterationSummary {
  competitorsFoundCount: number;
  marketAssessment: string;
  positioning: string;
  keyStrengths: string[];
  keyRisks: string[];
  overallScore: number;
  comparisonToPrevious?: string;
}

export interface ValidationIterationGenerationMeta {
  tokensUsed?: number;
  modelUsed?: string;
  durationMs?: number;
  creditsUsed?: number;
}

@Entity('validation_iterations')
@Index(['projectId', 'iterationNumber'], { unique: true })
@Index(['projectId', 'createdAt'])
export class ValidationIteration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Project;

  @Column({ type: 'int' })
  iterationNumber: number;

  @Column({ type: 'text' })
  ideaDescription: string;

  @Column({ type: 'varchar', length: 20, default: 'running' })
  status: ValidationIterationStatus;

  @Column('jsonb', { default: [] })
  deliverableIds: string[];

  @Column('jsonb', { default: [] })
  taskIds: string[];

  @Column('jsonb', { nullable: true })
  summary: ValidationIterationSummary | null;

  @Column('jsonb', { nullable: true })
  generationMeta: ValidationIterationGenerationMeta | null;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}
