import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * DashboardLayout - Pre-defined "LEGO" layouts for Digital Office
 * 
 * Each layout defines a set of widgets and their arrangement.
 * AI selects the best layout based on product analysis.
 */

export type LayoutType = 
  | 'startup_mvp' 
  | 'research_lab' 
  | 'design_studio' 
  | 'enterprise_ops' 
  | 'ecommerce_hub' 
  | 'content_factory';

export interface WidgetConfig {
  id: string;
  type: string; // 'agent_team', 'task_board', 'timeline', 'deliverables', 'chat', etc.
  title: string;
  gridArea: string; // CSS grid area name
  width: 'full' | 'half' | 'third' | 'quarter';
  height: 'auto' | 'fixed';
  collapsible: boolean;
}

export interface LayoutDefinition {
  type: LayoutType;
  name: string;
  description: string;
  icon: string;
  bestFor: string[];
  gridTemplate: string; // CSS grid template
  widgets: WidgetConfig[];
}

@Entity('dashboard_layouts')
export class DashboardLayout {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('varchar', { length: 50, unique: true })
  type: LayoutType;

  @Column('varchar', { length: 100 })
  name: string;

  @Column('text')
  description: string;

  @Column('varchar', { length: 50, default: 'layout-grid' })
  icon: string;

  @Column('text', { array: true, default: '{}' })
  bestFor: string[]; // Product types this layout is good for

  @Column('text')
  gridTemplate: string; // CSS grid-template-areas

  @Column('jsonb')
  widgets: WidgetConfig[];

  @Column('boolean', { default: true })
  isActive: boolean;

  @Column('int', { default: 0 })
  usageCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
