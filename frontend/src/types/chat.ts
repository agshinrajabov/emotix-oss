export type CardType =
  | 'competitor_landscape'
  | 'market_data'
  | 'persona_profile'
  | 'strategy_insight'
  | 'monetization_analysis'
  | 'intent_integration'
  | 'cross_project_link'
  | 'agent_thinking'
  | 'pm_synthesis'
  | 'generic_result'
  | 'swot_analysis'
  | 'journey_map'
  | 'data_chart'
  | 'wireframe'
  | 'flowchart'
  | 'comparison_matrix'
  | 'erd_diagram'
  | 'product_validation'
  | 'agent_summary'
  | 'business_model_canvas'
  | 'analytics_summary'
  | 'ga_connect_prompt'
  | 'ga_property_select'
  | 'ga_status_badge'
  | 'validation_report';

// ── Market Validation Report Card Data ──────────────────────────────────────

export interface ValidationDimensionScoreData {
  score: number;
  label: string;
  justification: string;
}

export interface ValidationRecommendationData {
  type: 'opportunity' | 'warning' | 'pivot' | 'next_step';
  title: string;
  body: string;
  priority: 'high' | 'medium' | 'low';
}

export interface ValidationEvidenceData {
  sourceCategory: string;
  sourceUrl: string;
  sourceTitle: string;
  snippet: string;
  publishedAt: string | null;
  sentiment: string;
  relevanceScore: number;
  evidenceType: string;
}

export interface ValidationReportCardData {
  reportId?: string;
  projectId?: string;
  overallScore: number;
  overallLabel: string;
  scores: {
    demandStrength: ValidationDimensionScoreData;
    competitionDensity: ValidationDimensionScoreData;
    willingnessToPay: ValidationDimensionScoreData;
    marketTiming: ValidationDimensionScoreData;
    accessibility: ValidationDimensionScoreData;
  };
  recommendations: ValidationRecommendationData[];
  evidence: ValidationEvidenceData[];
  evidenceStats: {
    totalResults: number;
    bySource: Record<string, number>;
    sourcesSearched: number;
    sourcesWithResults: number;
  };
  sourceWarning?: string;
  searchQueries: string[];
  executionTimeMs?: number;
  ideaDescription?: string;
  agentName?: string;
  agentRole?: string;
  previousScore?: number;
  isRevalidation?: boolean;
}

// ── Visual Card Data Interfaces ──────────────────────────────────────────────

export interface SwotAnalysisCardData {
  svg?: string;
  title: string;
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
}

export interface JourneyMapCardData {
  title: string;
  persona: { name: string; occupation: string };
  stages: Array<{
    name: string;
    duration?: string;
    touchpoints: string[];
    emotionScore?: number;
    emotion?: string;
    painPoints: string[];
    opportunities: string[];
  }>;
  criticalMoments?: string[];
}

export interface ChartCardData {
  title: string;
  chartType: 'bar' | 'line' | 'pie' | 'scatter';
  data: Array<{ label: string; value: number; category?: string; source?: string }>;
  xAxisLabel?: string;
  yAxisLabel?: string;
  findings: string[];
}

export interface WireframeComponent {
  type: string;
  label: string;
}

export interface WireframeCardData {
  svg?: string;
  pageName: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  components: Array<string | WireframeComponent>;
  annotations?: string[];
  layoutDescription?: string;
}

export interface FlowchartCardData {
  svg?: string;
  title: string;
  description: string;
  nodeCount?: number;
}

export interface ComparisonMatrixCardData {
  title: string;
  ourProduct: string;
  competitors: string[];
  features: Array<{
    name: string;
    ratings: Record<string, 'full' | 'partial' | 'none' | 'unknown'>;
  }>;
  insights: {
    advantages: string[];
    gaps: string[];
    recommendations: string[];
  };
}

export interface ErdDiagramCardData {
  svg?: string;
  title: string;
  description: string;
  tableCount?: number;
}

export interface ValidationScorecardData {
  overallScore: number;
  overallVerdict: 'Proceed' | 'Pivot' | 'Investigate';
  dimensions: Array<{
    name: string;
    score: number;
    status: 'green' | 'yellow' | 'red';
    rationale: string;
    recommendation: string;
  }>;
  risks: Array<{
    risk: string;
    severity: 'high' | 'medium' | 'low';
    mitigation: string;
  }>;
  validationActions: string[];
  bottomLine: string;
  keyFinding?: string;
  confidence?: 'high' | 'medium' | 'low';
  actionItems?: Array<{
    action: string;
    priority: 'high' | 'medium' | 'low';
    relatedAgent?: string;
  }>;
  cardReferences?: Array<{
    agentName: string;
    agentRole: string;
    cardType: string;
    messageId: string;
    referenceLabel: string;
  }>;
  dataQuality?: {
    completeness: number;
    gaps: string[];
  };
}

export interface GAConnectPromptCardData {
  message: string;
  workspaceId: string;
}

export interface GAPropertySelectCardData {
  integrationId: string;
  properties: Array<{ propertyId: string; propertyName: string }>;
  workspaceId: string;
}

export interface AnalyticsSummaryCardData {
  connected: boolean;
  propertySelected?: boolean;
  propertyName?: string;
  propertyId?: string;
  dateRange?: string;
  message?: string;
  availableProperties?: Array<{ id: string; name: string }>;
  summary?: {
    sessions: number;
    users: number;
    newUsers: number;
    bounceRate: number;
    avgSessionDuration: number;
    topPages: Array<{ path: string; views: number }>;
    topSources: Array<{ source: string; medium: string; sessions: number }>;
    topCountries: Array<{ country: string; users: number }>;
  };
}
