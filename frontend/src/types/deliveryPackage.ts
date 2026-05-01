export type PackageStatus = 'draft' | 'in_progress' | 'completed' | 'reviewed';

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
  | 'heuristic_evaluation'
  | 'persona'
  | 'meeting_notes'
  | 'chart'
  | 'site_map'
  | 'erd'
  // Product-centric types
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
  // Presentation types
  | 'slide_deck'
  | 'pitch_deck'
  | 'presentation'
  // Strategic types
  | 'swot_analysis'
  | 'business_model_canvas'
  | 'strategic_vision'
  | 'trend_analysis'
  | 'other';


export interface ResearchSource {
  id: string;
  url: string;
  title: string | null;
  snippet: string | null;
  fullContent: string | null;
  sourceType: string;
  relevanceScore: number | null;
  metadata: {
    domain?: string;
    searchQuery?: string;
    timestamp?: string;
    author?: string;
    publishDate?: string;
    [key: string]: any;
  } | null;
  accessedAt: string;
  updatedAt: string;
  agent?: {
    id: string;
    name: string;
    role: string;
  };
}

export interface Artifact {
  id: string;
  type: ArtifactType;
  title: string;
  description?: string;
  content: any;
  displayFormat: 'svg' | 'html' | 'json' | 'markdown';
  thumbnailUrl?: string;
  order: number;
  generatedAt: string;
  deliverableId?: string;
}

// ✅ NEW: Report layout types
export type ReportType = 'interview' | 'competitor' | 'journey' | 'survey' | 'research' | 'wireframe' | 'ui_design' | 'mind_map' | 'chart' | 'information_architecture' | 'heuristic_evaluation' | 'persona' | 'comprehensive';
export type HeaderStyle = 'bold' | 'elegant' | 'modern' | 'minimal';
export type SpacingStyle = 'compact' | 'comfortable' | 'spacious';
export type SectionWidth = 'full' | 'half' | 'third' | 'two-thirds';

export interface ReportTheme {
  primaryColor: string;
  accentColor: string;
  headerStyle: HeaderStyle;
  spacing: SpacingStyle;
  typography: {
    headingFont: string;
    bodyFont: string;
    codeFont?: string;
  };
}

export interface ReportSection {
  id: string;
  title: string;
  component: string;
  order: number;
  width: SectionWidth;
  highlight: boolean;
  collapsible?: boolean;
  icon?: string;
}

export interface VisualElements {
  showTimeline: boolean;
  showMetrics: boolean;
  showQuotes: boolean;
  showDiagrams: boolean;
  showCharts: boolean;
  showTables: boolean;
  showImages: boolean;
}

/**
 * 🔧 DYNAMIC SECTION TYPES
 * Allows AI to generate appropriate sections per deliverable type
 * instead of hardcoded Key Findings, Recommendations, etc.
 */
export interface DynamicSectionItem {
  title: string;
  body: string;
  tag?: string;  // Optional tag like "friction reduction", "opportunity"
}

export interface DynamicSection {
  id: string;                    // e.g., "site_structure", "pain_points"
  title: string;                 // e.g., "Site Structure", "Pain Points"
  icon?: string;                 // Lucide icon name: "layout", "target", "lightbulb"
  type: 'list' | 'grid' | 'text' | 'bullets';  // How to render
  color?: string;                // Accent color for this section
  items: string[] | DynamicSectionItem[];      // Content
  targetChapter?: 'research' | 'strategy';     // Route to specific chapter
}

/**
 * 🔧 DYNAMIC: Display configuration sent from backend
 * Frontend should use this instead of hardcoded values
 */
export interface ReportDisplayConfig {
  badgeText: string;           // e.g., "USER PERSONA", "COMPREHENSIVE RESEARCH"
  badgeBackgroundColor: string; // e.g., "#ede9fe"
  badgeTextColor: string;       // e.g., "#6d28d9"
  displayName: string;          // e.g., "User Persona Report"
  icon?: string;                // e.g., "user", "file-text"
}

export interface ReportLayout {
  type: ReportType;
  theme: ReportTheme;
  sections: ReportSection[];
  visualElements: VisualElements;
  metadata: {
    estimatedReadTime: number;
    complexity: 'simple' | 'moderate' | 'complex' | 'comprehensive';
    interactive: boolean;
  };
  /**
   * 🔧 DYNAMIC: Display configuration sent from backend
   * Frontend should use this instead of hardcoded values
   */
  displayConfig?: ReportDisplayConfig;
}

// Chapter artifact routing types (FR-018)
export interface ChapterArtifact {
  artifactId: string;
  type: string;
  title: string;
  subSection?: string;
}

export interface ChapterArtifacts {
  research: ChapterArtifact[];
  designs: ChapterArtifact[];
  strategy: ChapterArtifact[];
  documents: ChapterArtifact[];
}

// Extended quality breakdown with specificity and completeness
export interface QualityBreakdown {
  crossReferences?: number;
  coverage?: number;
  actionability?: number;
  specificity?: number;
  completeness?: number;
}

// Appendix data structure
export interface AppendixData {
  toolsUsed?: Array<{
    toolName: string;
    displayName: string;
    description?: string;
    deliverableCount: number;
    executedAt?: string;
  }>;
  sources?: Array<{
    title: string;
    url?: string;
    type: string;
    accessedAt?: string;
  }>;
  methodologyDetail?: string;
  processingTimeline?: Array<{
    phase: string;
    startedAt: string;
    completedAt: string;
    toolsUsed: string[];
  }>;
  totalProcessingTime?: number;
  participantCount?: number;
  competitorCount?: number;
}

export interface TaskDeliveryPackage {
  id: string;
  taskId: string;
  deliveredById: string;
  title: string;
  executiveSummary: string;
  methodology: string;
  artifacts: Artifact[];
  // 🔧 LEGACY FIELDS (kept for backward compatibility)
  keyFindings: string[];
  insights: string[];
  recommendations: string[];
  nextSteps: string[];
  customSections?: Record<string, any>; // Task-specific sections
  
  // 🔧 NEW: Dynamic sections - AI generates appropriate sections per deliverable type
  dynamicSections?: DynamicSection[];
  layout?: ReportLayout; // ✅ NEW: Layout configuration
  reportType?: ReportType; // ✅ NEW: Report type for dynamic badge/styling
  productType?: 'software' | 'design' | 'presentation' | 'report' | 'campaign' | 'research' | 'academic'; // ✅ NEW: Product type for specialized views
  
  // 🎯 PRIMARY PRODUCT (The actual deliverable - slides, code, designs)
  primaryProduct?: {
    type: 'slide_deck' | 'code_repository' | 'design_gallery' | 'dashboard' | 'campaign_kit' | 'document';
    data: any;
    downloadFormats?: string[];
  };
  
  // 📚 SUPPORTING CONTENT (Resources, analysis alongside the product)
  supportingContent?: {
    resources?: { title: string; url?: string; type: string; }[];
    methodology?: string;
    analysis?: { title: string; content: string; }[];
  };
  status: PackageStatus;
  reviewedById?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  tags: string[];
  viewCount: number;
  downloadCount: number;
  isFeatured: boolean;
  
  // Public sharing
  isPublic?: boolean;
  shareToken?: string;
  sharedAt?: string;
  
  createdAt: string;
  updatedAt: string;
  deliveredAt?: string;
  projectId?: string;
  workspaceId?: string;
  
  // Related deliverables (links to other deliverables in the same project)
  relatedDeliverables?: Array<{
    id: string;
    title: string;
    type: string;
    summary?: string;
    agentRole?: string;
  }>;
  
  // Research sources (web search results)
  researchSources?: ResearchSource[];
  
  // Relations (populated)
  task?: {
    id: string;
    title: string;
    description: string;
  };
  deliveredBy?: {
    id: string;
    name: string;
    role: string;
    avatarConfig?: any;
  };
  reviewedBy?: {
    id: string;
    name: string;
    role: string;
  };
  
  // Metadata (quality scoring, chapter routing, workflow context)
  metadata?: {
    qualityScore?: number;
    qualityLevel?: 'excellent' | 'good' | 'fair' | 'needs_improvement';
    qualityBreakdown?: QualityBreakdown;
    chapterArtifacts?: ChapterArtifacts;
    appendixData?: AppendixData;
    [key: string]: any;
  };

  // 🚀 DEPLOYMENT INFO (Extracted from build tasks)
  deploymentUrl?: string;
  deploymentStatus?: 'live' | 'building' | 'failed';
  deploymentSubdomain?: string;
}

/**
 * Lightweight summary for list pages — no artifact content
 */
export interface PackageSummary {
  id: string;
  title: string;
  executiveSummary: string; // Truncated to ~300 chars
  status: PackageStatus;
  reportType?: string;
  productType?: string;
  tags: string[];
  viewCount: number;
  downloadCount: number;
  createdAt: string;
  updatedAt: string;
  deliveredAt?: string;
  deploymentUrl?: string;
  agentRole?: string;
  agentName?: string;
  workspaceId?: string;
  projectId?: string;
  taskId: string;
  artifactTypeCounts: Record<string, number>;
  task?: {
    id: string;
    title: string;
  };
}

