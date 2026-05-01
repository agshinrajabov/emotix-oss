export interface User {
  id: string;
  email: string;
  name: string;
  avatar?: string;
  emailVerified?: boolean;
  phone?: string | null;
  location?: string | null;
  timezone?: string | null;
  bio?: string | null;
  isSuperAdmin?: boolean; // ✅ NEW: Added for role-based access control
}

export interface AvatarConfig {
  baseType: string;
  skinTone: string;
  hairStyle: string;
  hairColor: string;
  outfit: string;
  accessories: string[];
}

export interface Position {
  x: number;
  y: number;
  rotation: number;
}

export interface PersonalityTraits {
  communicationStyle: 'formal' | 'casual' | 'friendly';
  decisionMaking: 'data-driven' | 'intuitive' | 'collaborative';
  workStyle: 'fast' | 'thorough' | 'creative';
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  seniorityLevel: 'junior' | 'mid' | 'senior' | 'lead';
  // ✅ NEW: Simplified appearance
  color?: string; // Card background color
  profilePicture?: string | null; // Base64 or URL
  // ⚠️ DEPRECATED: Keep for backward compatibility
  avatarConfig?: AvatarConfig;
  position: Position;
  personalityTraits: PersonalityTraits;
  llmProvider: string;
  llmModel: string;
  temperature: number;
  skills: string[];
  reportsTo?: Agent | null;
  canApproveDecisions: boolean;
  status: string;
  isActive: boolean;
  // 🎯 Smart Background Mode
  isVisible?: boolean; // false = background agent (not shown in workspace)
  isAutoCreated?: boolean; // true = created by AI Autopilot
  createdAt: string;
  updatedAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  description?: string;
  backgroundTheme: string;
  agents?: Agent[];
  projects?: Project[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  status: string;
  deadline?: string;
  tasks?: Task[];
  websiteUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  assignedTo?: Agent | null;
  result?: any;
  deadline?: string;
  parentTaskId?: string | null;
  isPlanGenerated?: boolean;
  progress?: number;
  deliverables?: Deliverable[];
  blockedReason?: string | null; // Why task is blocked
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export type DeliverableType =
  // ✅ MASTER DELIVERABLES (User-facing comprehensive reports)
  | 'comprehensive_report'
  | 'research_report'
  | 'design_package'
  | 'project_summary'
  // Research (Internal - merged into master)
  | 'user_interview'
  | 'survey_results'
  | 'competitor_analysis'
  | 'analytics_report'
  | 'persona'
  | 'research_synthesis'
  | 'usability_test'
  | 'heuristic_evaluation'
  | 'web_research'  // Web search results
  // Design (Internal - merged into master)
  | 'journey_map'
  | 'user_flow'
  | 'wireframe'
  | 'ui_design'               // High-fidelity UI designs
  | 'flowchart'              // Process flow diagrams with decision branching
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
  
  // 📝 Professional Documents
  | 'professional_document'
  
  // 🆕 SOFTWARE DEVELOPMENT DELIVERABLES
  | 'code_component'
  | 'code_module'
  | 'api_documentation'
  | 'database_schema'
  | 'project_readme'
  | 'test_suite'
  | 'architecture_diagram'
  
  // 🆕 PRESENTATION DELIVERABLES
  | 'slide_deck'
  | 'pitch_deck'
  | 'poster'
  
  // 🆕 MARKETING DELIVERABLES  
  | 'landing_page'
  | 'email_template'
  | 'social_media_pack'
  | 'brand_guidelines'
  | 'ad_copy'
  
  // 🆕 BUSINESS DELIVERABLES
  | 'business_model_canvas'
  | 'swot_analysis'
  | 'financial_projection'
  | 'project_timeline'
  | 'pitch_document'
  | 'comparison_matrix'
  | 'table'
  
  // 🆕 ACADEMIC DELIVERABLES
  | 'research_paper'
  | 'bibliography'
  | 'thesis_outline'
  | 'literature_review'
  
  // 🆕 STRATEGIC DELIVERABLES
  | 'strategic_vision'
  | 'trend_analysis'
  | 'erd';

export type ExportFormat = 
  | 'svg' | 'pdf' | 'png' | 'jpeg' | 'json' | 'csv' | 'markdown' | 'html'
  | 'pptx' | 'docx' | 'xlsx' | 'zip';

export interface DeliverableContent {
  data: any;
  formats: {
    svg?: string;
    html?: string;
    markdown?: string;
    json?: any;
    csv?: string;
  };
  metadata: {
    toolUsed?: string;
    generatedBy?: string;
    dataSource?: 'real' | 'ai_generated' | 'hybrid';
    confidence?: number;
    processingTime?: number;
    deploymentUrl?: string; // ✅ NEW: For live deployments
    deploymentStatus?: string;
  };
}

export interface DeliverableDisplay {
  thumbnail?: string;
  previewable: boolean;
  downloadable: boolean;
  exportFormats: ExportFormat[];
}

export interface Deliverable {
  id: string;
  type: DeliverableType;
  title: string;
  description?: string | null;
  content: DeliverableContent;
  display: DeliverableDisplay;
  relatedDeliverables: string[];
  thumbnail?: string | null;
  isFeatured: boolean;
  isMaster?: boolean; // ✅ NEW: True for master deliverables (comprehensive reports)
  parentDeliverableId?: string | null; // ✅ NEW: Links subtask deliverables to master
  viewCount: number;
  downloadCount: number;
  taskId: string;
  task?: Task;
  generatedBy?: string | null;
  generatedByAgent?: Agent | null;
  // ✅ NEW: Quality Review Fields
  qualityScore?: number | null; // 0-100
  qualityLevel?: 'excellent' | 'good' | 'fair' | 'poor' | null;
  reviewFeedback?: {
    strengths: string[];
    improvements: string[];
    summary: string;
    criteria: { name: string; met: boolean; note?: string }[];
  } | null;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  autoReviewed?: boolean;
  humanReviewsApplied?: Array<{
    reviewerNote: string;
    appliedAt: string;
    rating?: 'positive' | 'negative';
    userId?: string;
  }> | null;
  // ✅ NEW: Human-like Analysis (Persona-based insights)
  analysis?: {
    executiveSummary: string;
    keyFindings: string[];
    insights: string[];
    recommendations: string[];
    nextSteps: string[];
    methodology?: string;
    agentNotes?: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface AgentMessage {
  id: string;
  content: string;
  type: string;
  sender: Agent;
  receiver: Agent;
  metadata?: any;
  isRead: boolean;
  timestamp: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

