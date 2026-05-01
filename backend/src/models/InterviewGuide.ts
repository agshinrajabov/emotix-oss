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

export type InterviewGuideType =
  | 'user_interview'
  | 'stakeholder_interview'
  | 'expert_interview'
  | 'customer_discovery';

export type InterviewGuideStatus = 'draft' | 'ready' | 'in_use' | 'archived';

export type InterviewQuestionCategory =
  | 'problem_validation'
  | 'solution_fit'
  | 'competitor_awareness'
  | 'willingness_to_pay'
  | 'current_behavior';

export interface InterviewQuestion {
  id: string;
  category: InterviewQuestionCategory;
  question: string;
  followUpPrompts: string[];
  estimatedMinutes: number;
  isRequired: boolean;
  order: number;
}

export interface InterviewGuideGenerationMeta {
  modelUsed: string;
  durationMs: number;
  creditsUsed: number;
  contextUsed: string[];
  version?: number;
}

@Entity('interview_guides')
@Index(['projectId'])
export class InterviewGuide {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Project;

  @Column('uuid', { nullable: true })
  personaDeliverableId: string | null;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  personaTarget: string | null;

  @Column('jsonb', { default: [] })
  questions: InterviewQuestion[];

  @Column({ type: 'int', default: 30 })
  estimatedDurationMinutes: number;

  @Column({ type: 'varchar', length: 50, default: 'user_interview' })
  interviewType: InterviewGuideType;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: InterviewGuideStatus;

  @Column('jsonb', { nullable: true })
  generationMeta: InterviewGuideGenerationMeta | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
