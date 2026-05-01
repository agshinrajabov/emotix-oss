/**
 * 🎨 DELIVERABLE TYPE DISPLAY UTILITIES
 * 
 * Provides consistent icons, colors, and labels for all deliverable types
 * across the application (cards, previews, exports)
 */

import {
  FileText,
  Layout,
  BarChart3,
  Image,
  LineChart,
  Code,
  Megaphone,
  Sparkles,
  Presentation,
  Globe,
  Mail,
  Grid,
  Briefcase,
  TrendingUp,
  BookOpen,
  Quote,
  Users,
  Map,
  GitBranch,
  PieChart,
  MessageSquare,
  FileCode,
  Database,
  FileJson,
  Palette,
  Target,
  Lightbulb,
  CheckSquare,
  type LucideIcon,
} from 'lucide-react';

// Deliverable type categories for grouping
export type DeliverableCategory = 
  | 'presentation'
  | 'business'
  | 'marketing'
  | 'code'
  | 'research'
  | 'design'
  | 'document'
  | 'data';

// Type display config
interface DeliverableTypeConfig {
  icon: LucideIcon;
  label: string;
  color: string;
  bgColor: string;
  category: DeliverableCategory;
}

// Complete mapping of all deliverable types
export const DELIVERABLE_TYPE_CONFIG: Record<string, DeliverableTypeConfig> = {
  // 🎤 PRESENTATION TYPES
  slide_deck: {
    icon: Presentation,
    label: 'Slide Deck',
    color: '#6366F1',
    bgColor: '#EEF2FF',
    category: 'presentation',
  },
  pitch_deck: {
    icon: Target,
    label: 'Pitch Deck',
    color: '#8B5CF6',
    bgColor: '#F5F3FF',
    category: 'presentation',
  },
  poster: {
    icon: Image,
    label: 'Poster',
    color: '#A855F7',
    bgColor: '#FAF5FF',
    category: 'presentation',
  },

  // 💼 BUSINESS TYPES
  business_model_canvas: {
    icon: Grid,
    label: 'Business Model Canvas',
    color: '#059669',
    bgColor: '#ECFDF5',
    category: 'business',
  },
  swot_analysis: {
    icon: Target,
    label: 'SWOT Analysis',
    color: '#10B981',
    bgColor: '#D1FAE5',
    category: 'business',
  },
  financial_projection: {
    icon: TrendingUp,
    label: 'Financial Projection',
    color: '#047857',
    bgColor: '#D1FAE5',
    category: 'business',
  },
  project_timeline: {
    icon: BarChart3,
    label: 'Project Timeline',
    color: '#0D9488',
    bgColor: '#CCFBF1',
    category: 'business',
  },
  pitch_document: {
    icon: Briefcase,
    label: 'Pitch Document',
    color: '#14B8A6',
    bgColor: '#CCFBF1',
    category: 'business',
  },

  // 📣 MARKETING TYPES
  landing_page: {
    icon: Globe,
    label: 'Landing Page',
    color: '#F97316',
    bgColor: '#FFF7ED',
    category: 'marketing',
  },
  email_template: {
    icon: Mail,
    label: 'Email Template',
    color: '#FB923C',
    bgColor: '#FFEDD5',
    category: 'marketing',
  },
  social_media_pack: {
    icon: Megaphone,
    label: 'Social Media Pack',
    color: '#EA580C',
    bgColor: '#FED7AA',
    category: 'marketing',
  },
  brand_guidelines: {
    icon: Palette,
    label: 'Brand Guidelines',
    color: '#C2410C',
    bgColor: '#FFEDD5',
    category: 'marketing',
  },
  ad_copy: {
    icon: MessageSquare,
    label: 'Ad Copy',
    color: '#9A3412',
    bgColor: '#FEF3C7',
    category: 'marketing',
  },

  // 💻 CODE TYPES
  code_component: {
    icon: Code,
    label: 'Code Component',
    color: '#3B82F6',
    bgColor: '#DBEAFE',
    category: 'code',
  },
  code_module: {
    icon: FileCode,
    label: 'Code Module',
    color: '#2563EB',
    bgColor: '#BFDBFE',
    category: 'code',
  },
  api_documentation: {
    icon: FileJson,
    label: 'API Documentation',
    color: '#1D4ED8',
    bgColor: '#DBEAFE',
    category: 'code',
  },
  database_schema: {
    icon: Database,
    label: 'Database Schema',
    color: '#1E40AF',
    bgColor: '#BFDBFE',
    category: 'code',
  },
  project_readme: {
    icon: BookOpen,
    label: 'README',
    color: '#3B82F6',
    bgColor: '#EFF6FF',
    category: 'code',
  },
  test_suite: {
    icon: CheckSquare,
    label: 'Test Suite',
    color: '#22C55E',
    bgColor: '#DCFCE7',
    category: 'code',
  },
  architecture_diagram: {
    icon: GitBranch,
    label: 'Architecture',
    color: '#6366F1',
    bgColor: '#E0E7FF',
    category: 'code',
  },

  // 🔬 RESEARCH TYPES
  research_report: {
    icon: BarChart3,
    label: 'Research Report',
    color: '#7C3AED',
    bgColor: '#EDE9FE',
    category: 'research',
  },
  comprehensive_report: {
    icon: FileText,
    label: 'Comprehensive Report',
    color: '#8B5CF6',
    bgColor: '#F5F3FF',
    category: 'research',
  },
  user_interview: {
    icon: Users,
    label: 'User Interview',
    color: '#A855F7',
    bgColor: '#FAF5FF',
    category: 'research',
  },
  survey_results: {
    icon: PieChart,
    label: 'Survey Results',
    color: '#9333EA',
    bgColor: '#F3E8FF',
    category: 'research',
  },
  competitor_analysis: {
    icon: Target,
    label: 'Competitor Analysis',
    color: '#7E22CE',
    bgColor: '#EDE9FE',
    category: 'research',
  },
  persona: {
    icon: Users,
    label: 'Persona',
    color: '#6B21A8',
    bgColor: '#F3E8FF',
    category: 'research',
  },
  web_research: {
    icon: Globe,
    label: 'Web Research',
    color: '#581C87',
    bgColor: '#FAF5FF',
    category: 'research',
  },
  research_paper: {
    icon: BookOpen,
    label: 'Research Paper',
    color: '#4C1D95',
    bgColor: '#EDE9FE',
    category: 'research',
  },
  bibliography: {
    icon: Quote,
    label: 'Bibliography',
    color: '#5B21B6',
    bgColor: '#F5F3FF',
    category: 'research',
  },
  thesis_outline: {
    icon: FileText,
    label: 'Thesis Outline',
    color: '#6D28D9',
    bgColor: '#EDE9FE',
    category: 'research',
  },
  literature_review: {
    icon: BookOpen,
    label: 'Literature Review',
    color: '#7C3AED',
    bgColor: '#F5F3FF',
    category: 'research',
  },

  // 🎨 DESIGN TYPES
  wireframe: {
    icon: Layout,
    label: 'Wireframe',
    color: '#EC4899',
    bgColor: '#FCE7F3',
    category: 'design',
  },
  ui_design: {
    icon: Sparkles,
    label: 'UI Design',
    color: '#DB2777',
    bgColor: '#FBCFE8',
    category: 'design',
  },
  mockup: {
    icon: Image,
    label: 'Mockup',
    color: '#BE185D',
    bgColor: '#FCE7F3',
    category: 'design',
  },
  prototype: {
    icon: Layout,
    label: 'Prototype',
    color: '#9D174D',
    bgColor: '#FBCFE8',
    category: 'design',
  },
  user_flow: {
    icon: GitBranch,
    label: 'User Flow',
    color: '#F472B6',
    bgColor: '#FCE7F3',
    category: 'design',
  },
  journey_map: {
    icon: Map,
    label: 'Journey Map',
    color: '#EC4899',
    bgColor: '#FDF2F8',
    category: 'design',
  },
  flowchart: {
    icon: GitBranch,
    label: 'Flowchart',
    color: '#DB2777',
    bgColor: '#FCE7F3',
    category: 'design',
  },
  mind_map: {
    icon: Lightbulb,
    label: 'Mind Map',
    color: '#BE185D',
    bgColor: '#FBCFE8',
    category: 'design',
  },
  information_architecture: {
    icon: Grid,
    label: 'Information Architecture',
    color: '#9D174D',
    bgColor: '#FCE7F3',
    category: 'design',
  },
  design_package: {
    icon: Palette,
    label: 'Design Package',
    color: '#831843',
    bgColor: '#FDF2F8',
    category: 'design',
  },
  style_guide: {
    icon: Palette,
    label: 'Style Guide',
    color: '#500724',
    bgColor: '#FCE7F3',
    category: 'design',
  },

  // 📊 DATA TYPES
  chart: {
    icon: LineChart,
    label: 'Chart',
    color: '#0EA5E9',
    bgColor: '#E0F2FE',
    category: 'data',
  },
  data_table: {
    icon: Grid,
    label: 'Data Table',
    color: '#0284C7',
    bgColor: '#BAE6FD',
    category: 'data',
  },
  infographic: {
    icon: PieChart,
    label: 'Infographic',
    color: '#0369A1',
    bgColor: '#E0F2FE',
    category: 'data',
  },
  metrics_dashboard: {
    icon: BarChart3,
    label: 'Metrics Dashboard',
    color: '#075985',
    bgColor: '#BAE6FD',
    category: 'data',
  },
  analytics_report: {
    icon: TrendingUp,
    label: 'Analytics Report',
    color: '#0C4A6E',
    bgColor: '#E0F2FE',
    category: 'data',
  },

  // 📝 DOCUMENT TYPES
  professional_document: {
    icon: FileText,
    label: 'Document',
    color: '#64748B',
    bgColor: '#F1F5F9',
    category: 'document',
  },
  project_summary: {
    icon: FileText,
    label: 'Project Summary',
    color: '#475569',
    bgColor: '#E2E8F0',
    category: 'document',
  },
  feature_spec: {
    icon: FileText,
    label: 'Feature Spec',
    color: '#334155',
    bgColor: '#F1F5F9',
    category: 'document',
  },
  design_brief: {
    icon: FileText,
    label: 'Design Brief',
    color: '#1E293B',
    bgColor: '#E2E8F0',
    category: 'document',
  },
  test_plan: {
    icon: CheckSquare,
    label: 'Test Plan',
    color: '#0F172A',
    bgColor: '#F1F5F9',
    category: 'document',
  },
  content_strategy: {
    icon: Lightbulb,
    label: 'Content Strategy',
    color: '#64748B',
    bgColor: '#F8FAFC',
    category: 'document',
  },
  meeting_notes: {
    icon: MessageSquare,
    label: 'Meeting Notes',
    color: '#475569',
    bgColor: '#F1F5F9',
    category: 'document',
  },
  decision_log: {
    icon: CheckSquare,
    label: 'Decision Log',
    color: '#334155',
    bgColor: '#E2E8F0',
    category: 'document',
  },
  feedback_summary: {
    icon: MessageSquare,
    label: 'Feedback Summary',
    color: '#1E293B',
    bgColor: '#F1F5F9',
    category: 'document',
  },
};

// Default config for unknown types
const DEFAULT_CONFIG: DeliverableTypeConfig = {
  icon: FileText,
  label: 'Deliverable',
  color: '#6B7280',
  bgColor: '#F3F4F6',
  category: 'document',
};

/**
 * Get display config for a deliverable type
 */
export function getDeliverableTypeConfig(type: string): DeliverableTypeConfig {
  return DELIVERABLE_TYPE_CONFIG[type] || DEFAULT_CONFIG;
}

/**
 * Get icon component for a deliverable type
 */
export function getDeliverableIcon(type: string): LucideIcon {
  return getDeliverableTypeConfig(type).icon;
}

/**
 * Get human-readable label for a deliverable type
 */
export function getDeliverableLabel(type: string): string {
  return getDeliverableTypeConfig(type).label;
}

/**
 * Get all types for a category
 */
export function getTypesByCategory(category: DeliverableCategory): string[] {
  return Object.entries(DELIVERABLE_TYPE_CONFIG)
    .filter(([_, config]) => config.category === category)
    .map(([type, _]) => type);
}

/**
 * Export format display config
 */
export const EXPORT_FORMAT_CONFIG: Record<string, { label: string; icon: LucideIcon }> = {
  svg: { label: 'SVG', icon: Image },
  pdf: { label: 'PDF', icon: FileText },
  png: { label: 'PNG', icon: Image },
  pptx: { label: 'PowerPoint', icon: Presentation },
  docx: { label: 'Word', icon: FileText },
  html: { label: 'HTML', icon: Code },
  markdown: { label: 'Markdown', icon: FileText },
  json: { label: 'JSON', icon: FileJson },
  csv: { label: 'CSV', icon: Grid },
  zip: { label: 'ZIP', icon: FileCode },
};
