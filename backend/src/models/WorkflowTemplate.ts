import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Workspace } from './Workspace';

/**
 * Node definition within a workflow template
 */
export interface WorkflowNodeDefinition {
  id: string;
  type: 'agent' | 'human_checkpoint' | 'start' | 'end';
  agentRole?: string; // 'ux_researcher', 'product_designer', etc.
  position: { x: number; y: number };
  taskTemplate?: {
    title: string;
    description: string;
    toolHint?: string; // Suggested tool for this node
  };
  isHumanCheckpoint?: boolean;
  label?: string;
}

/**
 * Edge definition connecting nodes
 */
export interface WorkflowEdgeDefinition {
  id: string;
  source: string; // Source node ID
  target: string; // Target node ID
  sourceHandle?: string;
  targetHandle?: string;
  contextFields?: string[]; // Which deliverable fields to pass
  label?: string;
}

/**
 * WorkflowTemplate
 * 
 * Pre-defined workflow patterns that can be instantiated for projects.
 * Similar to n8n workflow templates - defines nodes (agents) and their connections.
 */
@Entity('workflow_templates')
export class WorkflowTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('varchar', { length: 200 })
  name: string; // e.g., "UX Research Flow", "Design Sprint"

  @Column('text', { nullable: true })
  description: string;

  @ManyToOne(() => Workspace, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace: Workspace | null; // null = global template

  @Column('uuid', { nullable: true })
  workspaceId: string | null;

  @Column('jsonb')
  nodes: WorkflowNodeDefinition[];

  @Column('jsonb')
  edges: WorkflowEdgeDefinition[];

  @Column('varchar', { length: 50, nullable: true })
  category: string; // 'research', 'design', 'full_cycle', 'custom'

  @Column('boolean', { default: false })
  isDefault: boolean; // System-provided template

  @Column('boolean', { default: true })
  isActive: boolean;

  @Column('int', { default: 0 })
  usageCount: number;

  // === AUTO-GENERATION FIELDS (for workflow template generation) ===

  // How this template was created
  @Column('varchar', { default: 'manual' })
  source: 'auto_generated' | 'manual' | 'imported';

  // The autonomous cycle that generated this template
  @Column('uuid', { nullable: true })
  sourceCycleId: string | null;

  // Source project this was derived from
  @Column('uuid', { nullable: true })
  sourceProjectId: string | null;

  // Tags for better categorization and search
  @Column('simple-array', { default: '' })
  tags: string[];

  // Aggregated metrics from usage
  @Column('jsonb', { default: {} })
  metrics: {
    avgSuccessRate?: number;
    avgQualityScore?: number;
    avgCompletionTimeMs?: number;
    avgTotalCost?: number;
    lastUsedAt?: Date;
  };

  // Popularity score (for recommendations)
  @Column('int', { default: 0 })
  popularity: number;

  // Can be used by other workspaces
  @Column('boolean', { default: false })
  isPublic: boolean;

  // Requirements for using this template
  @Column('jsonb', { default: {} })
  requirements: {
    minAgents?: number;
    requiredRoles?: string[];
    estimatedTotalCredits?: number;
    estimatedTotalTimeMs?: number;
  };

  // Version control for template evolution
  @Column('int', { default: 1 })
  version: number;

  @Column('uuid', { nullable: true })
  previousVersionId: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
