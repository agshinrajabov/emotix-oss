import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  Index,
} from 'typeorm';
import { Workspace } from './Workspace';
import { Task } from './Task';

/**
 * 🎯 Project Category for Deliverable Classification
 * Determines what type of outputs this project produces
 */
export type ProjectCategory =
  | 'software_development'   // Code, APIs, documentation
  | 'design_product'         // UI/UX, wireframes, mockups
  | 'academic_research'      // Papers, slides, citations
  | 'marketing_campaign'     // Ads, landing pages, content
  | 'business_strategy'      // Pitch decks, plans, models
  | 'content_creation'       // Articles, videos, scripts
  | 'data_analysis'          // Dashboards, reports, charts
  | 'general';               // Fallback - reports + insights

@Entity('projects')
@Index(['status'])
export class Project {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Workspace, (workspace) => workspace.projects, { onDelete: 'CASCADE' })
  workspace: Workspace;

  @Column("varchar")
  name: string;

  @Column("text", { nullable: true })
  description: string | null;

  @Column('varchar', { default: 'active' })
  status: string; // 'active', 'completed', 'on_hold', 'cancelled'

  @OneToMany(() => Task, (task) => task.project)
  tasks: Task[];

  @Column("varchar", { nullable: true })
  deadline: Date | null;

  /**
   * Enhanced Project Context for AI Agents
   * These fields help agents generate better tasks and provide more relevant insights
   */

  // Project Type & Industry
  @Column('varchar', { nullable: true })
  projectType: string | null; // 'web_app', 'mobile_app', 'website', 'design_system', 'research', 'other'

  @Column('varchar', { nullable: true })
  industry: string | null; // 'fintech', 'healthcare', 'ecommerce', 'saas', 'education', etc.

  /**
   * 🎯 Project Category for Deliverable Classification
   * Determines what type of outputs this project needs
   */
  @Column('varchar', { nullable: true })
  projectCategory: ProjectCategory | null;

  // Website URL or App Name (dynamic based on project type)
  @Column('varchar', { nullable: true })
  websiteUrl: string | null; // For web apps and websites

  @Column('varchar', { nullable: true })
  appName: string | null; // For mobile apps

  // Target Audience
  @Column('jsonb', { nullable: true })
  targetAudience: {
    demographics?: string; // e.g., "25-40 year old professionals"
    userPersonas?: string[]; // e.g., ["Product Managers", "Developers"]
    marketSize?: string; // e.g., "B2B SaaS", "Consumer facing"
  } | null;

  // Project Goals & Objectives
  @Column('jsonb', { nullable: true })
  goals: {
    primary?: string; // Main goal
    secondary?: string[]; // Additional goals
    successMetrics?: string[]; // KPIs
  } | null;

  // Technical Context
  @Column('jsonb', { nullable: true })
  technicalContext: {
    platform?: string[]; // ['web', 'ios', 'android']
    techStack?: string[]; // ['react', 'node.js', 'postgresql']
    integrations?: string[]; // ['stripe', 'auth0', 'sendgrid']
  } | null;

  // Competitors & References
  @Column('jsonb', { nullable: true })
  competitorsAndReferences: {
    competitors?: string[]; // Competitor names/URLs
    inspirations?: string[]; // Reference products
    differentiators?: string; // What makes this project unique
  } | null;

  // Constraints & Requirements
  @Column('jsonb', { nullable: true })
  constraints: {
    budget?: string; // e.g., "< $50k", "Bootstrap"
    timeline?: string; // e.g., "3 months to MVP"
    teamSize?: string; // e.g., "2 designers, 3 developers"
    mustHaveFeatures?: string[]; // Critical features
  } | null;

  // Research Phase
  @Column('jsonb', { nullable: true })
  researchNeeds: {
    userResearchNeeded?: boolean;
    competitorAnalysisNeeded?: boolean;
    marketResearchNeeded?: boolean;
    usabilityTestingNeeded?: boolean;
    researchNotes?: string;
  } | null;

  // Design Phase
  @Column('jsonb', { nullable: true })
  designRequirements: {
    designSystemNeeded?: boolean;
    brandGuidelines?: string; // URL or description
    accessibilityLevel?: string; // 'WCAG AA', 'WCAG AAA'
    designNotes?: string;
    visualIdentity?: {
      theme: 'light' | 'dark' | 'auto';
      style: 'minimal' | 'bold' | 'luxury' | 'tech' | 'organic' | 'corporate' | 'playful';
      primaryColor: string;
      accentColor: string;
      backgroundColor: string;
      typography: 'sans' | 'serif' | 'mono';
    };
  } | null;

  // Project Stage
  @Column('varchar', { nullable: true, default: 'discovery' })
  stage: string | null; // 'discovery', 'research', 'design', 'development', 'testing', 'launch', 'post-launch'

  // AI Context (for better task generation)
  @Column('text', { nullable: true })
  aiContext: string | null; // Any additional context user wants AI to know

  /**
   * 🏢 Digital Office Fields
   * For the new "Prompt → Digital Office" flow
   */

  // Dashboard layout type (LEGO system)
  @Column('varchar', { length: 50, nullable: true })
  dashboardLayout: string | null; // 'startup_mvp', 'research_lab', 'design_studio', etc.

  // AI analysis of the product (from initial prompt)
  @Column('jsonb', { nullable: true })
  productAnalysis: {
    productType?: string; // 'saas', 'marketplace', 'mobile_app', etc.
    complexity?: 'low' | 'medium' | 'high';
    suggestedAgents?: string[]; // Agent roles suggested by AI
    suggestedTasks?: string[]; // Initial task titles
    keywords?: string[]; // Extracted keywords
    confidence?: number; // AI confidence in analysis (0-1)
    intent?: any; // ProjectIntent object
    reasoning?: string; // Senior CTO reasoning
  } | null;

  // 24/7 Autonomous mode
  @Column('boolean', { default: false })
  isAutonomous: boolean; // Enable 24/7 agent work

  @Column('int', { nullable: true })
  autonomousCreditBudget: number | null; // Max credits per cycle

  @Column('timestamp', { nullable: true })
  lastAutonomousRun: Date | null;

  /**
   * 💬 Chat-First UX Fields (006-chat-first-ux)
   * chatMode=true → session in the new chat interface
   * chatMode=false → legacy office/workflow UX
   */
  /**
   * 📊 Market Validation Context (052-market-validation-engine)
   * Accumulated market intelligence from validation reports
   */
  @Column('jsonb', { nullable: true })
  marketContext: {
    lastValidationScore?: number;
    lastValidationDate?: string;
    knownCompetitors?: Array<{ name: string; url?: string; lastSeen?: string }>;
    pricingBenchmarks?: { low?: number; median?: number; high?: number; currency?: string };
    demandTrend?: 'growing' | 'stable' | 'declining';
    keyFindings?: string[];
    totalValidations?: number;
    watchEnabled?: boolean;
  } | null;

  @Column({ type: 'boolean', default: false })
  chatMode: boolean;

  @Column({ type: 'varchar', length: 500, nullable: true })
  chatWelcomeMessage: string | null;

  /**
   * 🚀 Founder Lifecycle (054-founder-lifecycle-platform)
   */
  @Column({ type: 'int', nullable: true })
  portfolioOrder: number | null;

  @Column('jsonb', { nullable: true })
  lifecycleStatus: {
    validate?: { completed: boolean; completedAt?: string; reportId?: string };
    research?: { completed: boolean; completedAt?: string; deliverableIds?: string[] };
    design?: { completed: boolean; completedAt?: string; deliverableIds?: string[] };
    build?: { completed: boolean; completedAt?: string; deliverableIds?: string[] };
    launch?: { completed: boolean; completedAt?: string; deploymentId?: string };
    measure?: { completed: boolean; completedAt?: string; revalidationId?: string };
  } | null;

  /**
   * 📊 Portfolio Dashboard (059-portfolio-dashboard)
   */
  @Column({ type: 'boolean', default: false })
  starred: boolean;

  @Column({ type: 'text', nullable: true })
  portfolioNotes: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

