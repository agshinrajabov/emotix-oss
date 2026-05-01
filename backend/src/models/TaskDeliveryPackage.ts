import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Task } from './Task';
import { Agent } from './Agent';

export type PackageStatus = 'pending' | 'draft' | 'in_progress' | 'completed' | 'reviewed';

export type ArtifactType = 
  | 'user_interview'
  | 'survey'
  | 'survey_results'
  | 'journey_map'
  | 'wireframe'
  | 'user_flow'
  | 'mind_map'
  | 'flowchart'
  | 'competitor_analysis'
  | 'data_visualization'
  | 'information_architecture'
  | 'meeting_notes'
  | 'heuristic_evaluation'
  | 'persona'
  | 'chart'
  | 'site_map'
  | 'erd'
  // Product Types
  | 'slide_deck'
  | 'pitch_deck'
  | 'code_component'
  | 'code_module'
  | 'api_documentation'
  | 'database_schema'
  | 'technical_architecture'
  | 'ui_design'
  | 'social_media_content'
  | 'email_template'
  | 'ad_copy'
  | 'landing_page'
  // Strategic types
  | 'swot_analysis'
  | 'business_model_canvas'
  | 'strategic_vision'
  | 'trend_analysis'
  | 'other';

export interface Artifact {
  id: string;
  type: ArtifactType;
  title: string;
  description?: string;
  content: any; // JSON content from tool
  displayFormat: 'svg' | 'html' | 'json' | 'markdown';
  thumbnailUrl?: string;
  order: number;
  generatedAt: Date;
  deliverableId?: string; // Link to original Deliverable if migrated
}

@Entity('task_delivery_packages')
export class TaskDeliveryPackage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'taskId' })
  task: Task;

  @Column('uuid')
  taskId: string;

  @ManyToOne(() => Agent, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'deliveredById' })
  deliveredBy: Agent;

  @Column('uuid', { nullable: true })
  deliveredById?: string;

  // 📋 REPORT METADATA
  @Column('varchar', { length: 500 })
  title: string; // e.g., "E-commerce Checkout Flow Improvement Report"

  @Column('text', { nullable: true, default: '' })
  executiveSummary: string; // "What I did on this task" (human-like)

  @Column('text', { nullable: true, default: '' })
  methodology: string; // "How I did it" (research approach)

  // 🎨 ARTIFACTS (All deliverables from this task, ordered)
  @Column('jsonb')
  artifacts: Artifact[];

  // 📊 FINDINGS & INSIGHTS (AI-generated + Agent analysis combined)
  @Column('jsonb')
  keyFindings: string[];

  @Column('jsonb')
  insights: string[];

  @Column('jsonb')
  recommendations: string[];

  @Column('jsonb')
  nextSteps: string[];

  // 🔧 NEW: Dynamic sections (AI-generated appropriate sections per deliverable type)
  @Column('jsonb', { nullable: true })
  dynamicSections?: any[];

  // 🎨 CUSTOM SECTIONS (Task-specific content, e.g., quotes, SWOT, journey)
  @Column('jsonb', { nullable: true })
  customSections?: Record<string, any>;

  // 📐 LAYOUT METADATA (Frontend rendering configuration)
  @Column('jsonb', { nullable: true })
  layout?: any; // ReportLayout type from backend

  // 🏷️ REPORT TYPE (for dynamic badge/styling)
  @Column('varchar', { length: 50, nullable: true })
  reportType?: string; // 'interview' | 'persona' | 'heuristic_evaluation' | etc.

  // 📦 PRODUCT TYPE (For specialized views like Code, Design, Slides)
  @Column('varchar', { length: 50, nullable: true, default: 'report' })
  productType?: 'software' | 'design' | 'presentation' | 'report' | 'campaign' | 'research' | 'academic';

  // 🎯 PRIMARY PRODUCT (The actual deliverable - slides, code, designs)
  @Column('jsonb', { nullable: true })
  primaryProduct?: {
    type: 'slide_deck' | 'code_repository' | 'design_gallery' | 'dashboard' | 'campaign_kit' | 'document';
    data: any; // Product-specific structure
    downloadFormats?: string[]; // ['pptx', 'pdf', 'zip', 'png']
  };

  // 📚 SUPPORTING CONTENT (Resources, analysis alongside the product)
  @Column('jsonb', { nullable: true })
  supportingContent?: {
    resources?: { title: string; url?: string; type: string; }[];
    methodology?: string;
    analysis?: { title: string; content: string; }[];
  };

  // 📊 PARTIAL COMPLETION TRACKING
  @Column('boolean', { default: false })
  isPartial: boolean;

  @Column('int', { default: 0 })
  failedSubtaskCount: number;

  @Column('int', { default: 0 })
  totalSubtaskCount: number;

  // 📈 STATUS & REVIEW
  @Column({
    type: 'varchar',
    length: 20,
    default: 'draft',
  })
  status: PackageStatus;

  @ManyToOne(() => Agent, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewedById' })
  reviewedBy?: Agent;

  @Column('uuid', { nullable: true })
  reviewedById?: string;

  @Column('timestamp', { nullable: true })
  reviewedAt?: Date;

  @Column('text', { nullable: true })
  reviewNotes?: string;

  // 🏷️ METADATA
  @Column('simple-array', { nullable: true })
  tags: string[];

  @Column('int', { default: 0 })
  viewCount: number;

  @Column('int', { default: 0 })
  downloadCount: number;

  @Column('boolean', { default: false })
  isFeatured: boolean;

  // 🔗 PUBLIC SHARING
  @Column('boolean', { default: false })
  isPublic: boolean;

  @Column('varchar', { length: 64, nullable: true, unique: true })
  shareToken?: string; // Unique token for public access

  @Column('timestamp', { nullable: true })
  sharedAt?: Date;

  // 📅 TIMESTAMPS
  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column('timestamp', { nullable: true })
  deliveredAt?: Date; // When marked as completed

  // 🔗 RELATIONS METADATA
  @Column('uuid', { nullable: true })
  projectId?: string; // Denormalized for faster queries

  @Column('uuid', { nullable: true })
  workspaceId?: string; // Denormalized for faster queries

  // 🔥 NEW: Denormalized agent attribution for fast queries
  @Column('varchar', { length: 100, nullable: true })
  agentRole?: string; // e.g. "UI/UX Designer", "Marketing Specialist"

  @Column('varchar', { length: 200, nullable: true })
  agentName?: string; // e.g. "Casey (UD)", "Blake (MS-0287)"

  // 🔗 RELATED DELIVERABLES (links to other deliverables in the same project)
  @Column('jsonb', { nullable: true })
  relatedDeliverables?: Array<{
    id: string;
    title: string;
    type: string;
    summary?: string;
    agentRole?: string;
  }>;

  // 🔥 NEW: Workflow execution metadata including human reviews
  @Column('jsonb', { nullable: true })
  metadata?: {
    workflowExecutionId?: string;
    workflowNodeId?: string;
    workflowContext?: {
      humanReviews?: Array<{
        nodeId: string;
        agentRole: string;
        review: string;
        timestamp: string;
      }>;
      humanFeedback?: Array<{
        nodeId: string;
        feedback: string;
        timestamp: string;
      }>;
      projectKnowledge?: any;
      workflowProgress?: any;
      previousDeliverables?: any[];
    };
    // Pitch deck data (auto-generated)
    pitchDeck?: {
      html: string;
      slides: any[];
      totalSlides: number;
      title: string;
      generatedAt: string;
    };
    // Quality score from cross-deliverable synthesis
    qualityScore?: number;
    qualityLevel?: 'excellent' | 'good' | 'fair' | 'needs_improvement';
    qualityBreakdown?: {
      crossReferences: number;
      coverage: number;
      actionability: number;
      specificity?: number;
      completeness?: number;
    };
    crossReferenceCount?: number;
    // Explicit chapter-to-artifact routing for frontend report tabs
    chapterArtifacts?: {
      research: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
      designs: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
      strategy: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
      documents: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
    };
  };

  // 🚀 DEPLOYMENT INFO (Extracted from build tasks)
  @Column('varchar', { length: 500, nullable: true })
  deploymentUrl?: string;

  @Column('varchar', { length: 20, nullable: true })
  deploymentStatus?: 'live' | 'building' | 'failed';

  @Column('varchar', { length: 100, nullable: true })
  deploymentSubdomain?: string;
}

