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
 * Design Style Types
 */
export type UIDesignStyle = 
  | 'minimal'
  | 'bold'
  | 'playful'
  | 'corporate'
  | 'luxury'
  | 'startup'
  | 'healthcare'
  | 'fintech'
  | 'ecommerce'
  | 'saas';

/**
 * Screen Types
 */
export type UIScreenType = 
  | 'landing'
  | 'dashboard'
  | 'form'
  | 'list'
  | 'detail'
  | 'settings'
  | 'onboarding'
  | 'checkout'
  | 'profile'
  | 'auth';

/**
 * UIDesign Entity
 * High-fidelity AI-generated UI designs that can be copied to Figma
 * 
 * SEPARATE from Wireframes:
 * - Wireframes: Low-fidelity, sketch-style, grayscale
 * - UIDesigns: High-fidelity, polished, colorful, production-ready
 */
@Entity('ui_designs')
export class UIDesign {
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

  @Column({ type: 'varchar', length: 255 })
  screenName!: string;

  @Column({ type: 'varchar', length: 50 })
  screenType!: UIScreenType;

  @Column({ type: 'varchar', length: 50 })
  style!: UIDesignStyle;

  @Column({ type: 'varchar', length: 50 })
  deviceType!: 'mobile' | 'desktop' | 'tablet';

  @Column({ type: 'boolean', default: false })
  darkMode!: boolean;

  @Column('text')
  content!: string; // SVG code

  @Column('jsonb')
  metadata!: {
    components: string[];
    description: string;
    dimensions: {
      width: number;
      height: number;
    };
    generatedBy: 'ai_design_generator';
    generationTime?: number; // milliseconds
    primaryColor?: string;
    colorPalette?: {
      primary: string;
      secondary: string;
      accent: string;
      background: string;
    };
  };

  @Column({ type: 'varchar', length: 50, default: 'generated' })
  status!: 'generated' | 'copied_to_figma' | 'exported' | 'archived';

  @Column({ type: 'int', default: 0 })
  copyCount!: number; // Track how many times copied

  @Column({ type: 'int', default: 0 })
  exportCount!: number; // Track exports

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
   * Mark as exported
   */
  markAsExported(): void {
    this.status = 'exported';
    this.exportCount += 1;
  }

  /**
   * Archive this design
   */
  archive(): void {
    this.status = 'archived';
  }
}

