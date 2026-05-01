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

/**
 * Wireframe Entity
 * AI-generated SVG wireframes that can be copied to Figma
 */
@Entity('wireframes')
export class Wireframe {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Task, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'taskId' })
  task?: Task | null;

  @ManyToOne(() => Agent, { nullable: false })
  @JoinColumn({ name: 'agentId' })
  agent!: Agent;

  @ManyToOne(() => Project, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project!: Project;

  @ManyToOne(() => Workspace, { nullable: false })
  @JoinColumn({ name: 'workspaceId' })
  workspace!: Workspace;

  @Column({ type: 'varchar', length: 50, default: 'svg' })
  type!: 'svg';

  @Column('text')
  content!: string; // SVG code

  @Column('jsonb')
  metadata!: {
    pageName: string;
    deviceType: 'mobile' | 'desktop' | 'tablet';
    components: string[];
    layoutDescription: string;
    dimensions: {
      width: number;
      height: number;
    };
    generatedBy: 'ai_agent';
    generationTime?: number; // milliseconds
  };

  @Column({ type: 'varchar', length: 50, default: 'generated' })
  status!: 'generated' | 'copied_to_figma' | 'archived';

  @Column({ type: 'int', default: 0 })
  copyCount!: number; // Track how many times copied

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  /**
   * Mark as copied to Figma
   */
  markAsCopied(): void {
    this.status = 'copied_to_figma';
    this.copyCount += 1;
  }

  /**
   * Archive this wireframe
   */
  archive(): void {
    this.status = 'archived';
  }
}

