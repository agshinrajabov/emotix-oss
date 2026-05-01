/**
 * Report Layout Types
 * Defines the structure and styling for different report types
 */

export type ReportType = 'interview' | 'competitor' | 'journey' | 'survey' | 'research' | 'wireframe' | 'landing_page' | 'ui_design' | 'mind_map' | 'chart' | 'information_architecture' | 'heuristic_evaluation' | 'persona' | 'comprehensive' | 'professional_document' | 'strategic_vision' | 'trend_analysis' | 'presentation' | 'deployment';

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
  component: string; // Frontend component name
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
 * 🔧 DYNAMIC SECTION TYPE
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
 * Display configuration for report headers/badges
 * 🔧 DYNAMIC: This is sent from backend, not hardcoded in frontend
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
    estimatedReadTime: number; // in minutes
    complexity: 'simple' | 'moderate' | 'complex' | 'comprehensive';
    interactive: boolean;
  };
  /**
   * 🔧 DYNAMIC: Display configuration sent from backend
   * Frontend should use this instead of hardcoded values
   */
  displayConfig?: ReportDisplayConfig;
}

// Predefined color schemes for different report types
export const REPORT_THEMES: Record<ReportType, Partial<ReportTheme>> = {
  interview: {
    primaryColor: '#3B82F6', // Blue
    accentColor: '#F59E0B', // Amber
    headerStyle: 'elegant',
    spacing: 'comfortable',
  },
  competitor: {
    primaryColor: '#8B5CF6', // Purple
    accentColor: '#EC4899', // Pink
    headerStyle: 'bold',
    spacing: 'compact',
  },
  journey: {
    primaryColor: '#10B981', // Green
    accentColor: '#6366F1', // Indigo
    headerStyle: 'modern',
    spacing: 'spacious',
  },
  survey: {
    primaryColor: '#F97316', // Orange
    accentColor: '#14B8A6', // Teal
    headerStyle: 'modern',
    spacing: 'comfortable',
  },
  research: {
    primaryColor: '#6366F1', // Indigo
    accentColor: '#8B5CF6', // Purple
    headerStyle: 'elegant',
    spacing: 'comfortable',
  },
  wireframe: {
    primaryColor: '#64748B', // Slate
    accentColor: '#0EA5E9', // Sky
    headerStyle: 'minimal',
    spacing: 'compact',
  },
  landing_page: {
    primaryColor: '#0EA5E9', // Sky
    accentColor: '#6366F1', // Indigo
    headerStyle: 'modern',
    spacing: 'comfortable',
  },
  ui_design: {
    primaryColor: '#9333EA', // Purple (for high-fidelity design)
    accentColor: '#EC4899', // Pink (for creative polish)
    headerStyle: 'modern',
    spacing: 'comfortable',
  },
  mind_map: {
    primaryColor: '#8B5CF6', // Purple (for creativity/brainstorming)
    accentColor: '#EC4899', // Pink
    headerStyle: 'modern',
    spacing: 'spacious',
  },
  chart: {
    primaryColor: '#3B82F6', // Blue (for data/analytics)
    accentColor: '#10B981', // Green
    headerStyle: 'modern',
    spacing: 'comfortable',
  },
  information_architecture: {
    primaryColor: '#1E3A8A', // Dark Blue (for structure/organization)
    accentColor: '#FDE047', // Yellow (sticky note color)
    headerStyle: 'modern',
    spacing: 'spacious',
  },
  heuristic_evaluation: {
    primaryColor: '#7C3AED', // Purple (for expert evaluation)
    accentColor: '#F59E0B', // Amber (for severity ratings)
    headerStyle: 'modern',
    spacing: 'comfortable',
  },
  persona: {
    primaryColor: '#0891B2', // Cyan (for user-centric)
    accentColor: '#F472B6', // Pink (for personality)
    headerStyle: 'elegant',
    spacing: 'comfortable',
  },
  comprehensive: {
    primaryColor: '#1F2937', // Dark gray (for comprehensive/multi-tool)
    accentColor: '#6366F1', // Indigo
    headerStyle: 'bold',
    spacing: 'spacious',
  },
  professional_document: {
    primaryColor: '#2563EB', // Blue (for professional/formal documents)
    accentColor: '#10B981', // Green (for success/completion)
    headerStyle: 'elegant',
    spacing: 'comfortable',
  },
  strategic_vision: {
    primaryColor: '#7C3AED', // Violet
    accentColor: '#F472B6', // Pink
    headerStyle: 'modern',
    spacing: 'spacious',
  },
  trend_analysis: {
    primaryColor: '#8B5CF6', // Purple
    accentColor: '#F59E0B', // Amber
    headerStyle: 'modern',
    spacing: 'comfortable',
  },
  presentation: {
    primaryColor: '#F97316', // Orange (for presentations)
    accentColor: '#8B5CF6', // Purple
    headerStyle: 'bold',
    spacing: 'spacious',
  },
  deployment: {
    primaryColor: '#10B981', // Green (for live/success)
    accentColor: '#0EA5E9', // Sky blue
    headerStyle: 'modern',
    spacing: 'comfortable',
  },
};

