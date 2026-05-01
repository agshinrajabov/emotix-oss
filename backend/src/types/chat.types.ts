/**
 * Chat-First Workspace: Card type definitions
 * Used by UserAgentChat.cardType and UserAgentChat.cardData
 */

export type CardType =
  | 'competitor_landscape'
  | 'market_data'
  | 'persona_profile'
  | 'strategy_insight'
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
  | 'monetization_analysis'
  | 'business_model_canvas'
  | 'validation_report'
  | 'analytics_summary'
  | 'ga_connect_prompt'
  | 'ga_property_select'
  | 'ga_status_badge';

export interface CardDataBase {
  agentName: string;
  agentRole: string;
  generatedAt: string; // ISO timestamp
  editable: boolean;
  exportable: boolean;
}

export interface CompetitorCardData extends CardDataBase {
  type: 'competitor_landscape';
  summary: string;
  competitors: Array<{
    name: string;
    tagline: string;
    pricing?: string;
    strengths: string[];
    weaknesses: string[];
    marketPosition?: string;
    url?: string;
    logoUrl?: string;
  }>;
  totalFound: number;
  marketGap?: string;
}

export interface MarketCardData extends CardDataBase {
  type: 'market_data';
  summary: string;
  metrics: Array<{
    label: string;
    value: string;
    subtext?: string;
  }>;
  segments?: Array<{
    name: string;
    size?: string;
    description: string;
  }>;
  sources?: string[];
}

export interface PersonaCardData extends CardDataBase {
  type: 'persona_profile';
  personas: Array<{
    name: string;
    role: string;
    age?: string;
    goals: string[];
    painPoints: string[];
    quote?: string;
  }>;
}

export interface StrategyCardData extends CardDataBase {
  type: 'strategy_insight';
  summary: string;
  points: Array<{
    label: string;
    insight: string;
    priority: 'high' | 'medium' | 'low';
  }>;
}

export interface IntentCardData extends CardDataBase {
  type: 'intent_integration';
  detectedIntent: string;
  integrationId: string;
  integrationName: string;
  integrationDescription: string;
  confidence: number;
  actions: Array<{
    label: string;
    actionType: 'connect_integration' | 'generate_copy' | 'dismiss';
    payload?: Record<string, unknown>;
  }>;
}

export interface CrossProjectCardData extends CardDataBase {
  type: 'cross_project_link';
  referencedProjectId: string;
  referencedProjectName: string;
  overlap: string;
  sharedInsights?: string[];
  actions: Array<{
    label: string;
    actionType: 'navigate' | 'share_finding';
    targetProjectId: string;
  }>;
}

export interface SynthesisCardData extends CardDataBase {
  type: 'pm_synthesis';
  summary: string;
  keyActions: string[];
  specialistHighlights: Array<{
    agent: string;
    highlight: string;
  }>;
}

export interface SwotAnalysisCardData extends CardDataBase {
  type: 'swot_analysis';
  svg?: string;
  title: string;
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
}

export interface JourneyMapCardData extends CardDataBase {
  type: 'journey_map';
  title: string;
  persona: { name: string; occupation: string };
  stages: Array<{
    name: string;
    duration?: string;
    touchpoints: string[];
    emotionScore: number;
    painPoints: string[];
    opportunities: string[];
  }>;
  criticalMoments?: string[];
}

export interface ChartCardData extends CardDataBase {
  type: 'data_chart';
  title: string;
  chartType: 'bar' | 'line' | 'pie' | 'scatter';
  data: Array<{ label: string; value: number; category?: string }>;
  xAxisLabel?: string;
  yAxisLabel?: string;
  findings: string[];
}

export interface WireframeCardData extends CardDataBase {
  type: 'wireframe';
  svg?: string;
  pageName: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  components: string[];
  annotations?: string[];
}

export interface FlowchartCardData extends CardDataBase {
  type: 'flowchart';
  svg?: string;
  title: string;
  description: string;
  nodeCount?: number;
}

export interface ComparisonMatrixCardData extends CardDataBase {
  type: 'comparison_matrix';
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

export interface ErdDiagramCardData extends CardDataBase {
  type: 'erd_diagram';
  svg?: string;
  title: string;
  description: string;
  tableCount?: number;
}

export interface ValidationScorecardData extends CardDataBase {
  type: 'product_validation';
  overallScore: number;
  overallVerdict: 'Proceed' | 'Pivot' | 'Investigate';
  evidenceQuality?: 'strong' | 'moderate' | 'weak';
  dimensions: Array<{
    name: string;
    score: number;
    status: 'green' | 'yellow' | 'red';
    rationale: string;
    recommendation: string;
    evidenceSources?: EvidenceSource[];
  }>;
  risks: Array<{
    risk: string;
    severity: 'high' | 'medium' | 'low';
    mitigation: string;
  }>;
  validationActions: string[];
  bottomLine: string;
  dataQuality?: {
    completeness: number;
    gaps: string[];
  };
}

export type CardData =
  | CompetitorCardData
  | MarketCardData
  | PersonaCardData
  | StrategyCardData
  | IntentCardData
  | CrossProjectCardData
  | SynthesisCardData
  | SwotAnalysisCardData
  | JourneyMapCardData
  | ChartCardData
  | WireframeCardData
  | FlowchartCardData
  | ComparisonMatrixCardData
  | ErdDiagramCardData
  | ValidationScorecardData
  | AgentSummaryCardData;

export interface AgentSummaryCardData extends CardDataBase {
  type: 'agent_summary';
  headline: string;           // 1-2 sentence key finding (max 50 words)
  summary: string;            // 2-3 sentence executive summary (max 100 words)
  deliverableCount: number;   // Number of cards this agent produced
  cardTypes: string[];        // List of card types produced
  confidence: 'high' | 'medium' | 'low';
}

// ── Evidence & Research Quality Types ─────────────────────────────────────

export interface EvidencePoint {
  type: 'competitor' | 'persona' | 'market_data' | 'strategy' | 'technical';
  label: string;
  source: 'web_search' | 'generated';
}

export interface EvidenceSource {
  cardType: string;
  agentName: string;
  dataPoint: string;
}

export interface DeliverableMetadata {
  searchQueriesUsed?: string[];
  dataConfidence?: 'high' | 'medium' | 'low';
  evidencePoints?: EvidencePoint[];
}

export interface IntentDetectionResult {
  detected: boolean;
  integrationId: string | null;
  integrationName: string;
  integrationDescription: string;
  detectedIntent: string;
  confidence: number;
  actions: Array<{
    label: string;
    actionType: 'connect_integration' | 'generate_copy' | 'dismiss';
  }>;
}
