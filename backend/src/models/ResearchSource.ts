import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  JoinColumn,
} from 'typeorm';
import { Task } from './Task';
import { Agent } from './Agent';
import { Project } from './Project';
import { Workspace } from './Workspace';

@Entity('research_sources')
export class ResearchSource {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', nullable: true })
  taskId!: string | null;

  @ManyToOne(() => Task, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'taskId' })
  task!: Task | null;

  @Column({ type: 'uuid', nullable: true })
  agentId!: string | null;

  @ManyToOne(() => Agent, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'agentId' })
  agent!: Agent | null;

  @Column({ type: 'uuid', nullable: true })
  projectId!: string | null;

  @ManyToOne(() => Project, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'projectId' })
  project!: Project | null;

  @Column('uuid')
  workspaceId!: string;

  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace!: Workspace;

  @Column({ type: 'text' })
  url!: string;

  @Column({ type: 'text', nullable: true })
  title!: string | null;

  @Column({ type: 'text', nullable: true })
  snippet!: string | null;

  @Column({ type: 'text', nullable: true })
  fullContent!: string | null;

  @Column({
    type: 'varchar',
    length: 50,
    default: 'web_search',
  })
  sourceType!: string; // web_search, documentation, article, academic_paper, etc.

  @Column({ type: 'float', nullable: true })
  relevanceScore!: number | null; // 0-1 score of how relevant this source was

  @Column({ type: 'jsonb', nullable: true })
  metadata!: {
    author?: string;
    publishDate?: string;
    domain?: string;
    language?: string;
    keywords?: string[];
    citations?: number;
    searchQuery?: string;
    timestamp?: string;
    [key: string]: any;
  } | null;

  @CreateDateColumn()
  accessedAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

