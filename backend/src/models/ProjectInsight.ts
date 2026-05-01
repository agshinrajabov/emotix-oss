import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Project } from './Project';

@Entity('project_insights')
export class ProjectInsight {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project!: Project;

  @Column('uuid')
  projectId!: string;

  @Column('varchar')
  toolName!: string;

  @Column('uuid', { nullable: true })
  deliverableId!: string;

  @Column('text')
  summary!: string;

  @Column('jsonb', { default: [] })
  keyFindings!: string[];

  @Column('jsonb', { default: [] })
  recommendations!: string[];

  @Column('varchar', { default: 'medium' })
  confidence!: 'high' | 'medium' | 'low';

  @CreateDateColumn()
  createdAt!: Date;
}
