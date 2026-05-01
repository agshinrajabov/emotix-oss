import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  JoinColumn,
  Index,
} from 'typeorm';
import { Task } from './Task';
import { Agent } from './Agent';

export type DeliverableType =
  // ✅ MASTER DELIVERABLES (User-facing, comprehensive reports)
  | 'comprehensive_report'     // Main deliverable type - combines all research
  | 'research_report'          // Final research synthesis
  | 'design_package'           // Complete design deliverable
  | 'project_summary'          // Executive summary
  
  // Research (Internal - merged into master)
  | 'user_interview'
  | 'survey_results'
  | 'competitor_analysis'
  | 'comparison_matrix'       // P11: Competitor comparison matrix
  | 'analytics_report'
  | 'persona'
  | 'research_synthesis'
  | 'usability_test'
  | 'heuristic_evaluation'
  | 'web_research'  // ✨ Web search results
  
  // Design (Internal - merged into master)
  | 'journey_map'
  | 'user_flow'
  | 'wireframe'
  | 'ui_design'              // ✨ High-fidelity UI designs with full visual polish
  | 'flowchart'              // ✨ Process flow diagrams with decision branching
  | 'erd'                    // 🗄️ Entity-Relationship Diagrams for database schema
  | 'prototype'
  | 'mockup'
  | 'site_map'
  | 'information_architecture'
  | 'mind_map'
  
  // Documentation (Internal - merged into master)
  | 'design_brief'
  | 'feature_spec'
  | 'test_plan'
  | 'style_guide'
  | 'content_strategy'
  
  // Data (Internal - merged into master)
  | 'data_table'
  | 'chart'
  | 'infographic'
  | 'metrics_dashboard'
  
  // Collaboration (Internal - merged into master)
  | 'meeting_notes'
  | 'decision_log'
  | 'feedback_summary'
  
  // 📝 Professional Documents (Human-like text deliverables)
  | 'professional_document'   // Strategies, plans, recommendations, documentation
  
  // 🆕 SOFTWARE DEVELOPMENT DELIVERABLES
  | 'code_component'          // React/Vue/Angular component
  | 'code_module'             // Backend module or service
  | 'api_documentation'       // OpenAPI/Swagger docs
  | 'database_schema'         // ERD, migrations, schema
  | 'project_readme'          // README documentation
  | 'test_suite'              // Unit/integration tests
  | 'architecture_diagram'    // System architecture
  
  // 🆕 PRESENTATION DELIVERABLES
  | 'slide_deck'              // Full presentation (HTML/PPTX)
  | 'pitch_deck'              // Investor pitch slides
  | 'poster'                  // Conference/academic poster
  
  // 🆕 MARKETING DELIVERABLES  
  | 'landing_page'            // HTML/CSS landing page
  | 'multi_page_website'      // 🌐 Complete multi-page website (Home, About, Pricing, etc.)
  | 'email_template'          // Marketing email HTML
  | 'social_media_pack'       // Social media posts + images
  | 'brand_guidelines'        // Brand book/style guide
  | 'ad_copy'                 // Ad copy variations
  
  // 🆕 BUSINESS DELIVERABLES
  | 'business_model_canvas'   // BMC template
  | 'swot_analysis'           // SWOT diagram
  | 'financial_projection'    // Financial model/projections
  | 'project_timeline'        // Gantt chart/timeline
  | 'pitch_document'          // Written pitch doc
  
  // 🆕 ACADEMIC DELIVERABLES
  | 'research_paper'          // Formatted academic paper
  | 'bibliography'            // Citations/references
  | 'thesis_outline'          // Thesis structure
  | 'literature_review'      // Literature review document
  
  // 🆕 STRATEGIC DELIVERABLES
  | 'strategic_vision'       // Long-term strategy report
  | 'trend_analysis';        // Industry trend forecast

// 🆕 Extended export formats
export type ExportFormat = 
  | 'svg' | 'pdf' | 'png' | 'jpeg' | 'json' | 'csv' | 'markdown' | 'html'
  | 'pptx'      // PowerPoint
  | 'docx'      // Word document
  | 'xlsx'      // Excel spreadsheet
  | 'zip'       // Zipped files (for code)
  | 'tsx'       // TypeScript React
  | 'ts'        // TypeScript
  | 'py'        // Python
  | 'sql'       // SQL
  | 'yaml';     // YAML (OpenAPI, etc.)

export interface DeliverableContent {
  // Raw data from tool
  data: any;
  
  // Rendered formats (expanded)
  formats: {
    // Visual formats
    svg?: string;
    html?: string;
    png?: string;
    jpeg?: string;
    
    // Document formats
    markdown?: string;
    pdf?: string;        // Base64 or URL
    pptx?: string;       // Base64 or URL (PowerPoint)
    docx?: string;       // Base64 or URL (Word)
    xlsx?: string;       // Base64 or URL (Excel)
    
    // Data formats
    json?: any;
    csv?: string;
    yaml?: string;       // OpenAPI, configs
    
    // 🆕 Code formats
    code?: {
      files: {
        filename: string;
        content: string;
        language: string; // 'typescript', 'python', etc.
      }[];
      entryPoint?: string;  // Main file
      framework?: string;   // 'react', 'vue', 'express', etc.
    };
    
    // 🆕 Slide deck format
    slides?: {
      slides: {
        title: string;
        content: string;     // HTML or markdown
        notes?: string;      // Speaker notes
        layout?: 'title' | 'content' | 'two-column' | 'image';
      }[];
      theme?: string;
      totalSlides: number;
    };
  };
  
  // Metadata (expanded)
  metadata: {
    toolUsed?: string;
    generatedBy?: string;
    dataSource?: 'real' | 'ai_generated' | 'hybrid';
    confidence?: number;
    processingTime?: number;
    
    // 🆕 Extended metadata
    version?: string;           // Version number
    projectCategory?: string;   // software_development, design_product, etc.
    outputType?: 'document' | 'code' | 'presentation' | 'visual' | 'data';
    fileCount?: number;         // Number of files in code packages
    totalSize?: number;         // Total size in bytes
    references?: string[];      // External references/URLs
    
    // 🚀 Deployment metadata (for deployed websites)
    deploymentUrl?: string;     // Live URL: https://subdomain.emotix.app
    deploymentStatus?: 'live' | 'building' | 'failed';
    deploymentSubdomain?: string;
  };
}

export interface DeliverableDisplay {
  thumbnail?: string;
  previewable: boolean;
  downloadable: boolean;
  exportFormats: ExportFormat[];
}

@Entity('deliverables')
@Index(['taskId'])
@Index(['type'])
@Index(['isMaster'])
export class Deliverable {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('varchar')
  type: DeliverableType;

  @Column('text')
  title: string;

  @Column('text', { nullable: true })
  description: string | null;

  @Column('jsonb')
  content: DeliverableContent;

  @Column('jsonb')
  display: DeliverableDisplay;

  @Column('text', { array: true, default: '{}' })
  relatedDeliverables: string[];

  @Column('text', { nullable: true })
  thumbnail: string | null;

  @Column('boolean', { default: false })
  isFeatured: boolean;

  // ✅ NEW: Master Deliverable System
  @Column('boolean', { default: false })
  isMaster: boolean; // True for parent task's master deliverable

  @Column('uuid', { nullable: true })
  parentDeliverableId: string | null; // Links subtask deliverables to master

  @Column('int', { default: 0 })
  viewCount: number;

  @Column('int', { default: 0 })
  downloadCount: number;

  // ✅ NEW: Quality Review System
  @Column('int', { nullable: true })
  qualityScore: number | null; // 0-100 score from AI reviewer

  @Column('varchar', { nullable: true })
  qualityLevel: 'excellent' | 'good' | 'fair' | 'poor' | null;

  @Column('jsonb', { nullable: true })
  reviewFeedback: {
    strengths: string[];
    improvements: string[];
    summary: string;
    criteria: { name: string; met: boolean; note?: string }[];
  } | null;

  @Column('timestamp', { nullable: true })
  reviewedAt: Date | null;

  @Column('uuid', { nullable: true })
  reviewedBy: string | null; // Agent ID that performed review

  @Column('boolean', { default: false })
  autoReviewed: boolean; // True if reviewed by AI, false if manual

  @Column('jsonb', { nullable: true })
  humanReviewsApplied: Array<{
    reviewerNote: string;
    appliedAt: string;
    workflowNodeId?: string;
  }> | null;

  // ✅ NEW: Human-like Analysis (Persona-based insights)
  @Column('jsonb', { nullable: true })
  analysis: {
    executiveSummary: string;      // Quick overview in agent's voice
    keyFindings: string[];          // Main discoveries
    insights: string[];             // What it means
    recommendations: string[];      // What to do next
    nextSteps: string[];           // Actionable next steps
    methodology?: string;           // How the research was conducted (optional)
    agentNotes?: string;           // Personal notes from the agent (optional)
  } | null;

  // ✅ NEW: AI Reasoning Breakdown (Lead SE Observability)
  @Column('jsonb', { nullable: true })
  reasoning: {
    approach: string;              // "What was my approach?"
    decisions: string[];           // Key design/content decisions made
    alternatives: string[];        // Options considered but not chosen
    confidence: number;            // 0-100 confidence in the output
    toolsUsed: string[];           // Which tools were invoked
    contextUsed?: string;          // What context informed this decision
  } | null;

  @ManyToOne(() => Task, (task) => task.deliverables, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'taskId' })
  task: Task;

  @Column('uuid')
  taskId: string;

  @ManyToOne(() => Agent, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'generatedBy' })
  generatedByAgent: Agent | null;

  @Column('uuid', { nullable: true })
  generatedBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

