/**
 * ReportConfigService - Single Source of Truth for Tool → Report Type Mappings
 * 
 * This service provides a centralized, dynamic configuration for:
 * - Tool → Report Type mapping
 * - Tool → Deliverable Type mapping
 * - Report Type → Template Class mapping
 * - Report Type → Display Name mapping
 * 
 * NO HARDCODED KEYWORDS - All mappings are defined once and used everywhere.
 * 
 * @author Emotix Team
 * @version 2.0.0 - Professional Architecture Refactor
 */

import { ReportType } from '../types/ReportLayout';
import { logger } from '../config/logger';

/**
 * Configuration for a single tool's report behavior
 */
export interface ToolReportConfig {
  /** The report type this tool produces */
  reportType: ReportType;
  /** The deliverable type this tool creates */
  deliverableType: string;
  /** Display name for the report (e.g., "User Persona") */
  displayName: string;
  /** Which template class to use: 'interview' | 'journey' | 'competitor' | 'survey' | 'wireframe' | 'strategic' */
  templateCategory: 'interview' | 'journey' | 'competitor' | 'survey' | 'wireframe' | 'strategic';
  /** Whether this tool produces visual output (SVG diagrams, charts, etc.) */
  hasVisualOutput: boolean;
  /** Badge text for the report header */
  badgeText: string;
  /** Primary color for theming (hex) */
  primaryColor: string;
  /** Icon name for UI display (lucide icon name) */
  icon?: string;
  /** Methodology description for this tool */
  methodologyDescription?: string;
  /** Target chapter in the report viewer (research, designs, strategy, documents, appendix) */
  targetChapter: 'research' | 'designs' | 'strategy' | 'documents' | 'appendix';
}

/**
 * SINGLE SOURCE OF TRUTH: All tool → report configurations
 * 
 * To add a new tool:
 * 1. Add an entry here with all required fields
 * 2. That's it! No other files need to be modified.
 */
const TOOL_REPORT_CONFIG: Record<string, ToolReportConfig> = {
  // ============================================
  // RESEARCH TOOLS (Web search, data gathering)
  // ============================================
  web_search: {
    reportType: 'research',
    deliverableType: 'web_research',
    displayName: 'Web Research',
    templateCategory: 'interview',
    hasVisualOutput: false,
    badgeText: 'WEB RESEARCH',
    primaryColor: '#0891b2',
    icon: 'globe',
    methodologyDescription: 'Conducted web research to gather market insights and trends',
    targetChapter: 'research',
  },
  
  // ============================================
  // INTERVIEW-BASED TOOLS (Text-heavy reports)
  // ============================================
  conduct_ai_interview: {
    reportType: 'interview',
    deliverableType: 'user_interview', // ✅ FIX: Must match DeliverableService.mapToolToDeliverableType()
    displayName: 'User Interview',
    templateCategory: 'interview',
    hasVisualOutput: false,
    badgeText: 'USER INTERVIEW RESEARCH',
    primaryColor: '#6172f3',
    icon: 'users',
    methodologyDescription: 'Conducted in-depth user interviews to gather qualitative insights',
    targetChapter: 'research',
  },
  
  create_persona: {
    reportType: 'persona',
    deliverableType: 'persona',
    displayName: 'User Persona',
    templateCategory: 'interview',
    hasVisualOutput: false,
    badgeText: 'USER PERSONA',
    primaryColor: '#6d28d9',
    icon: 'user',
    methodologyDescription: 'Created detailed user personas based on research findings',
    targetChapter: 'research',
  },
  
  create_heuristic_evaluation: {
    reportType: 'heuristic_evaluation',
    deliverableType: 'heuristic_evaluation',
    displayName: 'Heuristic Evaluation',
    templateCategory: 'interview',
    hasVisualOutput: false,
    badgeText: 'HEURISTIC EVALUATION',
    primaryColor: '#9d174d',
    icon: 'check-square',
    methodologyDescription: 'Conducted heuristic evaluation to identify usability issues',
    targetChapter: 'research',
  },
  
  // ✅ NEW: Professional document tool (strategies, plans, documentation)
  generate_professional_response: {
    reportType: 'professional_document',
    deliverableType: 'professional_document',
    displayName: 'Professional Document',
    templateCategory: 'interview', // Text-based like interview reports
    hasVisualOutput: false,
    badgeText: 'PROFESSIONAL DOCUMENT',
    primaryColor: '#2563eb', // Blue
    icon: 'file-text',
    methodologyDescription: 'Created professional strategy, plan, or documentation deliverable',
    targetChapter: 'documents',
  },

  // ============================================
  // VISUAL TOOLS (Journey template with diagrams)
  // ============================================
  create_journey_map: {
    reportType: 'journey',
    deliverableType: 'journey_map',
    displayName: 'Journey Map',
    templateCategory: 'journey',
    hasVisualOutput: true,
    badgeText: 'USER JOURNEY MAP',
    primaryColor: '#6172f3',
    icon: 'map',
    methodologyDescription: 'Mapped user journeys to understand touchpoints and pain points',
    targetChapter: 'strategy',
  },
  
  create_flowchart: {
    reportType: 'journey',
    deliverableType: 'flowchart',
    displayName: 'User Flow',
    templateCategory: 'journey',
    hasVisualOutput: true,
    badgeText: 'USER FLOW DIAGRAM',
    primaryColor: '#6172f3',
    icon: 'git-branch',
    methodologyDescription: 'Created user flow diagrams to visualize navigation paths',
    targetChapter: 'strategy',
  },

  // 🗄️ Entity-Relationship Diagram
  create_erd: {
    reportType: 'journey',
    deliverableType: 'erd',
    displayName: 'Database Schema',
    templateCategory: 'journey',
    hasVisualOutput: true,
    badgeText: 'ENTITY-RELATIONSHIP DIAGRAM',
    primaryColor: '#2563eb',
    icon: 'database',
    methodologyDescription: 'Designed database schema with Entity-Relationship Diagram',
    targetChapter: 'strategy',
  },
  
  // Alias for create_flowchart (common alternative name)
  create_user_flow: {
    reportType: 'journey',
    deliverableType: 'user_flow',
    displayName: 'User Flow',
    templateCategory: 'journey',
    hasVisualOutput: true,
    badgeText: 'USER FLOW DIAGRAM',
    primaryColor: '#6172f3',
    icon: 'git-branch',
    methodologyDescription: 'Created user flow diagrams to visualize navigation paths',
    targetChapter: 'strategy',
  },

  create_mind_map: {
    reportType: 'mind_map',
    deliverableType: 'mind_map',
    displayName: 'Mind Map',
    templateCategory: 'journey',
    hasVisualOutput: true,
    badgeText: 'MIND MAP',
    primaryColor: '#9333ea',
    icon: 'git-branch',
    methodologyDescription: 'Created mind maps to visualize concepts and relationships',
    targetChapter: 'strategy',
  },
  
  visualize_data: {
    reportType: 'chart',
    deliverableType: 'chart',
    displayName: 'Analytics Chart',
    templateCategory: 'journey',
    hasVisualOutput: true,
    badgeText: 'ANALYTICS CHART', // 🔧 FIX: Changed from DATA VISUALIZATION
    primaryColor: '#2563eb',
    icon: 'bar-chart',
    methodologyDescription: 'Analyzed data and created visualizations to identify patterns',
    targetChapter: 'strategy',
  },

  
  create_information_architecture: {
    reportType: 'information_architecture',
    deliverableType: 'information_architecture',
    displayName: 'Information Architecture',
    templateCategory: 'journey',
    hasVisualOutput: true,
    badgeText: 'INFORMATION ARCHITECTURE',
    primaryColor: '#1e3a8a',
    icon: 'layout',
    methodologyDescription: 'Designed information architecture for optimal user navigation',
    targetChapter: 'strategy',
  },

  // ============================================
  // COMPETITOR ANALYSIS TOOLS
  // ============================================
  analyze_competitors: {
    reportType: 'competitor',
    deliverableType: 'competitor_analysis',
    displayName: 'Competitive Analysis',
    templateCategory: 'competitor',
    hasVisualOutput: false,
    badgeText: 'COMPETITIVE ANALYSIS',
    primaryColor: '#dc2626',
    icon: 'target',
    methodologyDescription: 'Analyzed competitors to understand market positioning',
    targetChapter: 'research',
  },
  

  research_competitors: {
    reportType: 'competitor',
    deliverableType: 'competitor_analysis',
    displayName: 'Competitor Discovery',
    templateCategory: 'competitor',
    hasVisualOutput: false,
    badgeText: 'SMART COMPETITOR DISCOVERY',
    primaryColor: '#dc2626',
    icon: 'search',
    methodologyDescription: 'Automatically discovered and analyzed competitors via web search',
    targetChapter: 'research',
  },
  
  create_comparison_matrix: {
    reportType: 'competitor',
    deliverableType: 'comparison_matrix',
    displayName: 'Comparison Matrix',
    templateCategory: 'competitor',
    hasVisualOutput: true,
    badgeText: 'COMPARISON MATRIX',
    primaryColor: '#dc2626',
    icon: 'grid',
    methodologyDescription: 'Created comparison matrix to evaluate competitive landscape',
    targetChapter: 'strategy',
  },

  // ============================================
  // STRATEGIC TOOLS
  // ============================================
  predict_industry_trends: {
    reportType: 'trend_analysis',
    deliverableType: 'trend_analysis',
    displayName: 'Trend Forecast',
    templateCategory: 'strategic',
    hasVisualOutput: true,
    badgeText: 'TREND FORECAST',
    primaryColor: '#8b5cf6',
    icon: 'trending-up',
    methodologyDescription: 'Analyzed market signals to forecast future industry trends',
    targetChapter: 'strategy',
  },
  
  create_strategic_vision: {
    reportType: 'strategic_vision',
    deliverableType: 'strategic_vision',
    displayName: 'Strategic Vision',
    templateCategory: 'strategic',
    hasVisualOutput: true,
    badgeText: 'STRATEGY',
    primaryColor: '#7c3aed',
    icon: 'telescope',
    methodologyDescription: 'Developed a comprehensive strategic vision for future growth',
    targetChapter: 'documents',
  },

  // ============================================
  // SURVEY TOOLS
  // ============================================
  create_ai_survey: {
    reportType: 'survey',
    deliverableType: 'survey_results', // ✅ FIX: Must match DeliverableService.mapToolToDeliverableType()
    displayName: 'Survey',
    templateCategory: 'survey',
    hasVisualOutput: false,
    badgeText: 'SURVEY RESEARCH',
    primaryColor: '#059669',
    icon: 'clipboard-list',
    methodologyDescription: 'Distributed surveys to gather quantitative feedback',
    targetChapter: 'research',
  },

  // Alias for create_ai_survey (common alternative name)
  conduct_ai_survey: {
    reportType: 'survey',
    deliverableType: 'survey_results', // ✅ FIX: Must match DeliverableService.mapToolToDeliverableType()
    displayName: 'Survey',
    templateCategory: 'survey',
    hasVisualOutput: false,
    badgeText: 'SURVEY RESEARCH',
    primaryColor: '#059669',
    icon: 'clipboard-list',
    methodologyDescription: 'Distributed surveys to gather quantitative feedback',
    targetChapter: 'research',
  },

  // ============================================
  // WIREFRAME TOOLS
  // ============================================
  create_wireframe: {
    reportType: 'wireframe',
    deliverableType: 'wireframe',
    displayName: 'Wireframe',
    templateCategory: 'wireframe',
    hasVisualOutput: true,
    badgeText: 'WIREFRAME DESIGN',
    primaryColor: '#7c3aed',
    icon: 'layout',
    methodologyDescription: 'Created wireframes to visualize design concepts',
    targetChapter: 'designs',
  },

  // ============================================
  // UI DESIGN TOOLS (High-Fidelity)
  // ============================================
  create_ui_design: {
    reportType: 'ui_design', // ✅ NEW: Separate report type for high-fidelity UI designs
    deliverableType: 'ui_design',
    displayName: 'UI Design',
    templateCategory: 'wireframe', // Uses wireframe template for layout
    hasVisualOutput: true,
    badgeText: 'UI DESIGN', // ✅ Will now show "UI DESIGN" instead of "WIREFRAME DESIGN"
    primaryColor: '#9333ea',
    icon: 'palette',
    methodologyDescription: 'Created high-fidelity UI designs with full visual polish',
    targetChapter: 'designs',
  },

  // ============================================
  // DATA TOOLS (Tables, Analytics)
  // ============================================
  create_table: {
    reportType: 'research',
    deliverableType: 'data_table', // ✅ P11 Fix: Match Deliverable.ts
    displayName: 'Data Table',
    templateCategory: 'interview',
    hasVisualOutput: false,
    badgeText: 'DATA TABLE',
    primaryColor: '#0d9488',
    icon: 'table',
    methodologyDescription: 'Created structured data tables for analysis and comparison',
    targetChapter: 'research',
  },
  
  get_google_analytics_data: {
    reportType: 'research',
    deliverableType: 'analytics_report', // ✅ FIX: Must match DeliverableService.mapToolToDeliverableType()
    displayName: 'Analytics Data',
    templateCategory: 'interview',
    hasVisualOutput: false,
    badgeText: 'ANALYTICS DATA',
    primaryColor: '#ea580c',
    icon: 'bar-chart-2',
    methodologyDescription: 'Gathered analytics data to understand user behavior patterns',
    targetChapter: 'research',
  },
  
  // ============================================
  // COLLABORATION TOOLS
  // ============================================
  organize_team_meeting: {
    reportType: 'research',
    deliverableType: 'meeting_notes',
    displayName: 'Team Meeting',
    templateCategory: 'interview',
    hasVisualOutput: false,
    badgeText: 'TEAM MEETING',
    primaryColor: '#8b5cf6',
    icon: 'users',
    methodologyDescription: 'Organized team meetings for collaboration and alignment',
    targetChapter: 'documents',
  },

  // ============================================
  // PRESENTATION TOOLS (P11 Fix)
  // ============================================
  create_slide_deck: {
    reportType: 'presentation',
    deliverableType: 'slide_deck',
    displayName: 'Slide Deck',
    templateCategory: 'strategic',
    hasVisualOutput: true,
    badgeText: 'PRESENTATION',
    primaryColor: '#f97316',
    icon: 'presentation',
    methodologyDescription: 'Created professional slide deck presentation',
    targetChapter: 'documents',
  },

  create_pitch_deck: {
    reportType: 'presentation',
    deliverableType: 'pitch_deck',
    displayName: 'Pitch Deck',
    templateCategory: 'strategic',
    hasVisualOutput: true,
    badgeText: 'PITCH DECK',
    primaryColor: '#8b5cf6',
    icon: 'presentation',
    methodologyDescription: 'Created investor pitch deck with key metrics',
    targetChapter: 'documents',
  },

  // ============================================
  // BUSINESS TOOLS (P11 Fix)
  // ============================================
  create_business_model_canvas: {
    reportType: 'strategic_vision',
    deliverableType: 'business_model_canvas',
    displayName: 'Business Model Canvas',
    templateCategory: 'strategic',
    hasVisualOutput: true,
    badgeText: 'BUSINESS MODEL',
    primaryColor: '#059669',
    icon: 'layout-grid',
    methodologyDescription: 'Developed Business Model Canvas for strategic planning',
    targetChapter: 'documents',
  },

  create_swot_analysis: {
    reportType: 'strategic_vision',
    deliverableType: 'swot_analysis',
    displayName: 'SWOT Analysis',
    templateCategory: 'strategic',
    hasVisualOutput: true,
    badgeText: 'SWOT ANALYSIS',
    primaryColor: '#dc2626',
    icon: 'grid-2x2',
    methodologyDescription: 'Conducted SWOT analysis for strategic positioning',
    targetChapter: 'documents',
  },

  // ============================================
  // MARKETING TOOLS (P11 Fix)
  // ============================================
  create_landing_page: {
    reportType: 'landing_page',
    deliverableType: 'landing_page',
    displayName: 'Landing Page',
    templateCategory: 'wireframe',
    hasVisualOutput: true,
    badgeText: 'LANDING PAGE',
    primaryColor: '#0ea5e9',
    icon: 'globe',
    methodologyDescription: 'Designed landing page layout and content',
    targetChapter: 'designs',
  },

  create_email_template: {
    reportType: 'research',
    deliverableType: 'email_template',
    displayName: 'Email Template',
    templateCategory: 'interview',
    hasVisualOutput: false,
    badgeText: 'EMAIL TEMPLATE',
    primaryColor: '#64748b',
    icon: 'mail',
    methodologyDescription: 'Created marketing email template',
    targetChapter: 'research',
  },

  create_meta_ads_campaign: {
    reportType: 'professional_document',
    deliverableType: 'marketing_campaign',
    displayName: 'Meta Ads Campaign',
    templateCategory: 'strategic',
    hasVisualOutput: false,
    badgeText: 'META ADS CAMPAIGN',
    primaryColor: '#0ea5e9',
    icon: 'facebook',
    methodologyDescription: 'Structured social media marketing campaign with targeted ad sets',
    targetChapter: 'documents',
  },

  create_ad_creative: {
    reportType: 'professional_document',
    deliverableType: 'ad_creative',
    displayName: 'Ad Creative',
    templateCategory: 'interview',
    hasVisualOutput: false,
    badgeText: 'AD CREATIVE',
    primaryColor: '#6366f1',
    icon: 'image',
    methodologyDescription: 'Developed ad copy and visual concepts for marketing assets',
    targetChapter: 'documents',
  },

  // ============================================
  // SOFTWARE DEVELOPMENT TOOLS (P11 Fix)
  // ============================================
  generate_code_component: {
    reportType: 'research',
    deliverableType: 'code_component',
    displayName: 'Code Component',
    templateCategory: 'interview',
    hasVisualOutput: false,
    badgeText: 'CODE COMPONENT',
    primaryColor: '#22c55e',
    icon: 'code',
    methodologyDescription: 'Generated reusable code component',
    targetChapter: 'research',
  },

  // ============================================
  // DESIGN TOOLS (P11 Fix - Missing)
  // ============================================
  create_site_map: {
    reportType: 'information_architecture',
    deliverableType: 'site_map',
    displayName: 'Site Map',
    templateCategory: 'journey',
    hasVisualOutput: true,
    badgeText: 'SITE MAP',
    primaryColor: '#6366f1',
    icon: 'sitemap',
    methodologyDescription: 'Created site map for navigation structure',
    targetChapter: 'strategy',
  },

  // ============================================
  // DEPLOYMENT TOOLS (Website Live Publishing)
  // ============================================
  deploy_to_cloudflare: {
    reportType: 'deployment',
    deliverableType: 'deployment',
    displayName: 'Live Website',
    templateCategory: 'strategic',
    hasVisualOutput: false,
    badgeText: 'LIVE WEBSITE',
    primaryColor: '#10b981', // Green for success/live
    icon: 'globe',
    methodologyDescription: 'Deployed website to live URL for public access',
    targetChapter: 'designs',
  },

  // ============================================
  // COMPREHENSIVE (Multi-Tool) REPORTS
  // ============================================
  // This is a special "virtual" tool that represents tasks using multiple tools
  _comprehensive: {
    reportType: 'comprehensive',
    deliverableType: 'comprehensive_report',
    displayName: 'Comprehensive Research',
    templateCategory: 'interview', // Uses interview template as base
    hasVisualOutput: true, // May include visuals from subtasks
    badgeText: 'COMPREHENSIVE RESEARCH',
    primaryColor: '#1f2937',
    icon: 'layers',
    methodologyDescription: 'Combined multiple research methods for comprehensive analysis',
    targetChapter: 'research',
  },
  
  // ============================================
  // GENERAL RESEARCH (Fallback)
  // ============================================
  _research: {
    reportType: 'research',
    deliverableType: 'research',
    displayName: 'Research',
    templateCategory: 'interview',
    hasVisualOutput: false,
    badgeText: 'RESEARCH',
    primaryColor: '#6b7280',
    icon: 'search',
    methodologyDescription: 'Conducted general research and analysis',
    targetChapter: 'research',
  },
};

/**
 * Reverse mapping: Deliverable Type → Tool Name
 * Auto-generated from TOOL_REPORT_CONFIG
 */
const DELIVERABLE_TO_TOOL: Record<string, string> = Object.entries(TOOL_REPORT_CONFIG).reduce(
  (acc, [toolName, config]) => {
    acc[config.deliverableType] = toolName;
    return acc;
  },
  {} as Record<string, string>
);

/**
 * Reverse mapping: Report Type → Config
 * Auto-generated from TOOL_REPORT_CONFIG (first match wins)
 */
const REPORT_TYPE_TO_CONFIG: Record<ReportType, ToolReportConfig> = Object.values(TOOL_REPORT_CONFIG).reduce(
  (acc, config) => {
    if (!acc[config.reportType]) {
      acc[config.reportType] = config;
    }
    return acc;
  },
  {} as Record<ReportType, ToolReportConfig>
);

/**
 * ReportConfigService - Centralized configuration access
 */
export class ReportConfigService {
  /**
   * Get the full configuration for a tool
   */
  static getToolConfig(toolName: string): ToolReportConfig | null {
    const config = TOOL_REPORT_CONFIG[toolName];
    if (!config) {
      logger.warn('⚠️ No report config found for tool', { toolName });
      return null;
    }
    return config;
  }

  /**
   * Get report type for a tool
   */
  static getReportTypeForTool(toolName: string): ReportType {
    const config = this.getToolConfig(toolName);
    return config?.reportType || 'research';
  }

  /**
   * Get deliverable type for a tool
   */
  static getDeliverableTypeForTool(toolName: string): string {
    const config = this.getToolConfig(toolName);
    return config?.deliverableType || 'research';
  }

  /**
   * Get template category for a tool
   */
  static getTemplateCategoryForTool(toolName: string): 'interview' | 'journey' | 'competitor' | 'survey' | 'wireframe' | 'strategic' {
    const config = this.getToolConfig(toolName);
    return config?.templateCategory || 'interview';
  }

  /**
   * Get display name for a tool's report
   */
  static getDisplayNameForTool(toolName: string): string {
    const config = this.getToolConfig(toolName);
    return config?.displayName || 'Research';
  }

  /**
   * Check if a tool produces visual output
   */
  static hasVisualOutput(toolName: string): boolean {
    const config = this.getToolConfig(toolName);
    return config?.hasVisualOutput || false;
  }

  /**
   * 🔧 DYNAMIC: Check if a report type has visual content
   * No hardcoded lists - derived from tool configs
   */
  static hasVisualOutputForReportType(reportType: ReportType): boolean {
    const config = REPORT_TYPE_TO_CONFIG[reportType];
    return config?.hasVisualOutput || false;
  }

  /**
   * 🔧 DYNAMIC: Get icon for a report type
   * No hardcoded maps - derived from tool configs
   */
  static getIconForReportType(reportType: ReportType): string {
    const config = REPORT_TYPE_TO_CONFIG[reportType];
    return config?.icon || 'file-text';
  }

  /**
   * 🔧 DYNAMIC: Get methodology description for a report type
   * No hardcoded descriptions - derived from tool configs
   */
  static getMethodologyDescriptionForReportType(reportType: ReportType): string {
    const config = REPORT_TYPE_TO_CONFIG[reportType];
    return config?.methodologyDescription || 'Conducted research and analysis';
  }

  /**
   * 🔧 DYNAMIC: Get all report types that have visual output
   * Useful for comprehensive reports to know which types need visual sections
   */
  static getVisualReportTypes(): ReportType[] {
    return Object.values(REPORT_TYPE_TO_CONFIG)
      .filter(config => config.hasVisualOutput)
      .map(config => config.reportType);
  }

  /**
   * Get report type from deliverable type
   */
  static getReportTypeForDeliverable(deliverableType: string): ReportType {
    const toolName = DELIVERABLE_TO_TOOL[deliverableType];
    if (toolName) {
      return this.getReportTypeForTool(toolName);
    }
    
    // Fallback: Check if deliverableType matches a report type directly
    if (deliverableType in REPORT_TYPE_TO_CONFIG) {
      return deliverableType as ReportType;
    }
    
    return 'research';
  }

  /**
   * Get report type from an array of deliverables
   * 
   * 🎯 CORE PRINCIPLE: Deliverables are the SOURCE OF TRUTH
   * 
   * Decision Flow:
   * 1. Deliverables exist → type comes from deliverables
   *    - Multiple DIFFERENT types → 'comprehensive' (synthesize)
   *    - Single type (even N deliverables) → that specific type
   * 2. No deliverables → use requiredTool or infer from task title
   * 
   * This is the ONLY correct way - deliverables reflect actual work done.
   */
  static getReportTypeForDeliverables(
    deliverables: Array<{ type: string }>,
    task?: { parentTaskId?: string | null; title?: string; requiredTool?: string | null; hasSubtasks?: boolean }
  ): ReportType {
    // ═══════════════════════════════════════════════════════════════════
    // STEP 1: Analyze deliverables (if any exist)
    // ═══════════════════════════════════════════════════════════════════
    if (deliverables.length > 0) {
      // Collect unique report types from deliverables
      const foundTypes = new Set<ReportType>();
      
      for (const deliverable of deliverables) {
        const reportType = this.getReportTypeForDeliverable(deliverable.type);
        foundTypes.add(reportType);
      }

      // 'research' is a generic catch-all - exclude it if other types exist
      if (foundTypes.size > 1 && foundTypes.has('research')) {
        foundTypes.delete('research');
      }

      // 🎯 DECISION: Multiple different types = comprehensive report
      // This synthesizes insights from different research methods
      if (foundTypes.size > 1) {
        logger.info('📊 [ReportType] COMPREHENSIVE - Multiple deliverable types detected', {
          deliverableCount: deliverables.length,
          uniqueTypes: [...foundTypes],
          decision: 'Synthesize different research methods into unified report',
        });
        return 'comprehensive';
      }

      // Single type - use it directly
      // Even 5 interviews = interview report (not comprehensive)
      if (foundTypes.size === 1) {
        const singleType = [...foundTypes][0];
        logger.info('📊 [ReportType] SPECIFIC - Single deliverable type', {
          deliverableCount: deliverables.length,
          reportType: singleType,
          decision: 'All deliverables are same type',
        });
        return singleType;
      }
    }

    // ═══════════════════════════════════════════════════════════════════
    // STEP 2: No deliverables - use fallbacks
    // ═══════════════════════════════════════════════════════════════════
    
    // Try requiredTool first (most accurate fallback)
    if (task?.requiredTool) {
      const config = this.getToolConfig(task.requiredTool);
      if (config) {
        logger.info('📊 [ReportType] FALLBACK - Using requiredTool (no deliverables)', {
          requiredTool: task.requiredTool,
          reportType: config.reportType,
        });
        return config.reportType;
      }
    }

    // Try inferring from task title
    if (task?.title) {
      const inferredType = this.inferReportTypeFromTaskTitle(task.title);
      logger.info('📊 [ReportType] FALLBACK - Inferred from task title', {
        taskTitle: task.title,
        inferredType,
      });
      return inferredType;
    }

    // Ultimate fallback
    logger.warn('📊 [ReportType] FALLBACK - No data available, using research');
    return 'research';
  }

  /**
   * 🔧 FALLBACK: Infer report type from task title when no deliverables exist
   * This handles cases where AI Autopilot creates tasks without setting requiredTool
   */
  static inferReportTypeFromTaskTitle(taskTitle: string): ReportType {
    const titleLower = taskTitle.toLowerCase();
    
    // Interview patterns
    if (titleLower.includes('interview') || 
        titleLower.includes('generative') ||
        titleLower.includes('talk to users') ||
        titleLower.includes('user research')) {
      return 'interview';
    }
    
    // Survey patterns
    if (titleLower.includes('survey') || 
        titleLower.includes('questionnaire') ||
        titleLower.includes('poll')) {
      return 'survey';
    }
    
    // Persona patterns
    if (titleLower.includes('persona') || 
        titleLower.includes('user profile') ||
        titleLower.includes('target user')) {
      return 'persona';
    }
    
    // Journey map patterns
    if (titleLower.includes('journey') || 
        titleLower.includes('experience map') ||
        titleLower.includes('customer journey')) {
      return 'journey';
    }
    
    // Competitor patterns
    if (titleLower.includes('competitor') || 
        titleLower.includes('competitive') ||
        titleLower.includes('competition')) {
      return 'competitor';
    }
    
    // Heuristic evaluation patterns
    if (titleLower.includes('heuristic') || 
        titleLower.includes('usability evaluation') ||
        titleLower.includes('ux audit') ||
        titleLower.includes('quality') && titleLower.includes('review')) {
      return 'heuristic_evaluation';
    }
    
    // Information architecture patterns
    if (titleLower.includes('information architecture') || 
        titleLower.includes(' ia ') ||
        titleLower.includes('site structure') ||
        titleLower.includes('navigation structure')) {
      return 'information_architecture';
    }
    
    // Mind map patterns
    if (titleLower.includes('mind map') || 
        titleLower.includes('brainstorm') ||
        titleLower.includes('ideation')) {
      return 'mind_map';
    }
    
    // Wireframe patterns
    if (titleLower.includes('wireframe') || 
        titleLower.includes('mockup') ||
        titleLower.includes('prototype')) {
      return 'wireframe';
    }
    
    // User flow patterns
    if (titleLower.includes('user flow') || 
        titleLower.includes('flowchart') ||
        titleLower.includes('process flow')) {
      return 'journey';
    }
    
    // Data/chart patterns
    if (titleLower.includes('visualize') || 
        titleLower.includes('chart') ||
        titleLower.includes('graph') ||
        titleLower.includes('data analysis')) {
      return 'chart';
    }
    
    // Strategic/Vision patterns
    const strategicType = this.inferStrategicType(titleLower);
    if (strategicType) {
      return strategicType;
    }
    
    // Default fallback
    return 'research';
  }

  // Fallback for Strategic Vision (inferred)
  static inferStrategicType(taskTitle: string): ReportType | null {
    if (taskTitle.toLowerCase().includes('vision') || taskTitle.toLowerCase().includes('strategy') || taskTitle.toLowerCase().includes('future')) {
      return 'strategic_vision';
    }
    return null;
  }

  /**
   * Check if this is a multi-deliverable (comprehensive) task
   */
  static isComprehensiveTask(deliverables: Array<{ type: string }>): boolean {
    const foundTypes = new Set<ReportType>();
    
    for (const deliverable of deliverables) {
      const reportType = this.getReportTypeForDeliverable(deliverable.type);
      foundTypes.add(reportType);
    }

    // Remove 'research' from consideration
    if (foundTypes.size > 1 && foundTypes.has('research')) {
      foundTypes.delete('research');
    }

    return foundTypes.size > 1;
  }

  /**
   * Get all deliverable types found in an array
   * Useful for comprehensive reports that need to show multiple sections
   */
  static getDeliverableTypeSummary(deliverables: Array<{ type: string; title?: string }>): Array<{
    type: string;
    reportType: ReportType;
    displayName: string;
    count: number;
    titles: string[];
  }> {
    const summary: Record<string, { 
      type: string;
      reportType: ReportType; 
      displayName: string; 
      count: number;
      titles: string[];
    }> = {};

    for (const deliverable of deliverables) {
      const reportType = this.getReportTypeForDeliverable(deliverable.type);
      const displayName = this.getDisplayNameForReportType(reportType);
      
      if (!summary[deliverable.type]) {
        summary[deliverable.type] = {
          type: deliverable.type,
          reportType,
          displayName,
          count: 0,
          titles: [],
        };
      }
      
      summary[deliverable.type].count++;
      if (deliverable.title) {
        summary[deliverable.type].titles.push(deliverable.title);
      }
    }

    return Object.values(summary);
  }

  /**
   * Get template category for a report type
   */
  static getTemplateCategoryForReportType(reportType: ReportType): 'interview' | 'journey' | 'competitor' | 'survey' | 'wireframe' | 'strategic' {
    const config = REPORT_TYPE_TO_CONFIG[reportType];
    return config?.templateCategory || 'interview';
  }

  /**
   * Get display name for a report type
   */
  static getDisplayNameForReportType(reportType: ReportType): string {
    const config = REPORT_TYPE_TO_CONFIG[reportType];
    return config?.displayName || 'Research';
  }

  /**
   * Get display name for a deliverable type (maps deliverable type → report type → display name)
   */
  static getDisplayNameForDeliverableType(deliverableType: string): string {
    const reportType = this.getReportTypeForDeliverable(deliverableType);
    return this.getDisplayNameForReportType(reportType);
  }

  /**
   * Get badge text for a report type
   */
  static getBadgeTextForReportType(reportType: ReportType): string {
    const config = REPORT_TYPE_TO_CONFIG[reportType];
    return config?.badgeText || 'RESEARCH';
  }

  /**
   * Get primary color for a report type
   */
  static getPrimaryColorForReportType(reportType: ReportType): string {
    const config = REPORT_TYPE_TO_CONFIG[reportType];
    return config?.primaryColor || '#6172f3';
  }

  /**
   * 🔧 DYNAMIC: Get full display configuration for a report type
   * 
   * This is sent to the frontend so it doesn't need hardcoded values.
   * The frontend reads badge text, colors, etc. from this config.
   */
  static getDisplayConfigForReportType(reportType: ReportType): {
    badgeText: string;
    badgeBackgroundColor: string;
    badgeTextColor: string;
    displayName: string;
    icon: string;
  } {
    const config = REPORT_TYPE_TO_CONFIG[reportType];
    
    // Generate badge colors from primary color
    const primaryColor = config?.primaryColor || '#6172f3';
    
    // Color palette mapping (primary → badge background/text)
    const colorPalette: Record<string, { bg: string; text: string }> = {
      '#6172f3': { bg: '#eef2ff', text: '#4338ca' }, // Indigo
      '#6d28d9': { bg: '#ede9fe', text: '#6d28d9' }, // Violet
      '#9d174d': { bg: '#fce7f3', text: '#9d174d' }, // Rose
      '#9333ea': { bg: '#f3e8ff', text: '#9333ea' }, // Purple
      '#2563eb': { bg: '#dbeafe', text: '#2563eb' }, // Blue
      '#1e3a8a': { bg: '#dbeafe', text: '#1e3a8a' }, // Dark Blue
      '#dc2626': { bg: '#fee2e2', text: '#dc2626' }, // Red
      '#059669': { bg: '#d1fae5', text: '#059669' }, // Green
      '#7c3aed': { bg: '#ede9fe', text: '#7c3aed' }, // Violet
      '#1f2937': { bg: '#f3f4f6', text: '#1f2937' }, // Gray (comprehensive)
    };
    
    const colors = colorPalette[primaryColor] || { bg: '#f3f4f6', text: '#374151' };
    
    return {
      badgeText: config?.badgeText || 'RESEARCH',
      badgeBackgroundColor: colors.bg,
      badgeTextColor: colors.text,
      displayName: config?.displayName || 'Research',
      icon: this.getIconForReportType(reportType),
    };
  }

  /**
   * Get target chapter for a deliverable type
   * Used by DeliveryPackageService to build chapterArtifacts
   */
  static getTargetChapterForDeliverable(deliverableType: string): 'research' | 'designs' | 'strategy' | 'documents' | 'appendix' {
    const toolName = DELIVERABLE_TO_TOOL[deliverableType];
    if (toolName) {
      const config = TOOL_REPORT_CONFIG[toolName];
      if (config) return config.targetChapter;
    }
    // Fallback: check all configs for matching deliverableType
    for (const config of Object.values(TOOL_REPORT_CONFIG)) {
      if (config.deliverableType === deliverableType) {
        return config.targetChapter;
      }
    }
    return 'research'; // Default fallback
  }

  /**
   * Get all registered tool names
   */
  static getAllToolNames(): string[] {
    return Object.keys(TOOL_REPORT_CONFIG);
  }

  /**
   * Get all registered report types
   */
  static getAllReportTypes(): ReportType[] {
    return [...new Set(Object.values(TOOL_REPORT_CONFIG).map(c => c.reportType))];
  }

  /**
   * Check if a tool is registered
   */
  static isToolRegistered(toolName: string): boolean {
    return toolName in TOOL_REPORT_CONFIG;
  }

  /**
   * Log the current configuration (for debugging)
   */
  static logConfiguration(): void {
    logger.info('📋 ReportConfigService Configuration', {
      totalTools: Object.keys(TOOL_REPORT_CONFIG).length,
      tools: Object.keys(TOOL_REPORT_CONFIG),
      reportTypes: this.getAllReportTypes(),
    });
  }
}

// Export the config for direct access if needed
export { TOOL_REPORT_CONFIG, DELIVERABLE_TO_TOOL, REPORT_TYPE_TO_CONFIG };

