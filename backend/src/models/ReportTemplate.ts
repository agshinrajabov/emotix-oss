/**
 * ReportTemplate Entity - Custom report templates for workspaces
 * 
 * Enables workspaces to create, share, and reuse report templates
 * with custom styling, sections, and layouts.
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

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
import { Workspace } from './Workspace';

// =============================================================================
// TEMPLATE TYPES
// =============================================================================

/**
 * Template category
 */
export type TemplateCategory = 
  | 'interview'
  | 'journey'
  | 'competitor'
  | 'strategic'
  | 'survey'
  | 'wireframe'
  | 'document'
  | 'custom';

/**
 * Section definition in a template
 */
export interface TemplateSection {
  id: string;
  name: string;
  type: 'title' | 'summary' | 'list' | 'grid' | 'chart' | 'table' | 'freeform';
  required: boolean;
  order: number;
  config?: Record<string, any>;
}

/**
 * Layout configuration
 */
export interface TemplateLayout {
  type: 'single-column' | 'two-column' | 'grid' | 'cards';
  headerStyle?: 'centered' | 'left-aligned' | 'with-logo';
  showTableOfContents?: boolean;
  pageBreaks?: boolean;
}

/**
 * Styling configuration
 */
export interface TemplateStyling {
  primaryColor?: string;
  accentColor?: string;
  fontFamily?: string;
  headingFont?: string;
  fontSize?: 'small' | 'medium' | 'large';
  theme?: 'light' | 'dark' | 'professional' | 'creative';
  customCSS?: string;
}

// =============================================================================
// ENTITY
// =============================================================================

@Entity('report_templates')
@Index(['workspace', 'category'])
@Index(['isPublic'])
export class ReportTemplate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({
    type: 'varchar',
    length: 50,
    default: 'custom',
  })
  category!: TemplateCategory;

  @Column({ type: 'jsonb', default: {} })
  layout!: TemplateLayout;

  @Column({ type: 'jsonb', default: [] })
  sections!: TemplateSection[];

  @Column({ type: 'jsonb', default: {} })
  styling!: TemplateStyling;

  @ManyToOne(() => Workspace, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspace_id' })
  workspace?: Workspace;

  @Column({ type: 'uuid', name: 'workspace_id', nullable: true })
  workspaceId?: string;

  @Column({ type: 'boolean', default: false })
  isPublic!: boolean;

  @Column({ type: 'boolean', default: false })
  isFeatured!: boolean;

  @Column({ type: 'integer', default: 0 })
  usageCount!: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  thumbnailUrl?: string;

  @Column({ type: 'text', array: true, default: '{}' })
  tags!: string[];

  @Column({ type: 'varchar', length: 255, nullable: true })
  createdBy?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // ===========================================================================
  // METHODS
  // ===========================================================================

  /**
   * Check if template can be edited by a user
   */
  canEdit(userId: string, workspaceId: string): boolean {
    // System templates (no workspace) can't be edited
    if (!this.workspaceId) return false;
    
    // Must be in the same workspace
    if (this.workspaceId !== workspaceId) return false;
    
    // Creator can always edit
    if (this.createdBy === userId) return true;
    
    // TODO: Check workspace admin permissions
    return true;
  }

  /**
   * Check if template is visible to a workspace
   */
  isVisibleTo(workspaceId: string): boolean {
    // Public templates are visible to all
    if (this.isPublic) return true;
    
    // Private templates only visible to their workspace
    return this.workspaceId === workspaceId;
  }

  /**
   * Clone template for another workspace
   */
  clone(newWorkspaceId: string, createdBy: string): Partial<ReportTemplate> {
    return {
      name: `${this.name} (Copy)`,
      description: this.description,
      category: this.category,
      layout: { ...this.layout },
      sections: this.sections.map(s => ({ ...s })),
      styling: { ...this.styling },
      workspaceId: newWorkspaceId,
      isPublic: false,
      isFeatured: false,
      usageCount: 0,
      tags: [...this.tags],
      createdBy,
    };
  }
}
