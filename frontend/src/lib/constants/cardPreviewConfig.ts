/**
 * Card Preview Configuration
 * Maps each card type to its compact preview display config.
 * Used by CompactCardPreview to render collapsed card views.
 */

export interface CardPreviewConfig {
  icon: string;
  label: string;
  headlineExtractor: (data: any) => string;
  keyMetricExtractor: (data: any) => string | null;
}

function firstSentence(text: string | undefined | null): string {
  if (!text) return 'View details';
  const match = text.match(/^[^.!?]+[.!?]/);
  return match ? match[0].trim() : text.slice(0, 120);
}

export const CARD_PREVIEW_CONFIG: Record<string, CardPreviewConfig> = {
  competitor_landscape: {
    icon: 'Users',
    label: 'Competitor Research',
    headlineExtractor: (d) => firstSentence(d?.summary),
    keyMetricExtractor: (d) => {
      const count = Array.isArray(d?.competitors) ? d.competitors.length : 0;
      return count > 0 ? `${count} competitors found` : null;
    },
  },
  strategy_insight: {
    icon: 'Lightbulb',
    label: 'Strategy Insight',
    headlineExtractor: (d) => firstSentence(d?.summary),
    keyMetricExtractor: (d) => {
      const topPoint = Array.isArray(d?.points) && d.points.length > 0 ? d.points[0] : null;
      return topPoint?.label ?? null;
    },
  },
  comparison_matrix: {
    icon: 'Table2',
    label: 'Product Comparison',
    headlineExtractor: (d) => {
      if (d?.title) return d.title;
      const competitorCount = Array.isArray(d?.competitors) ? d.competitors.length : 0;
      return competitorCount > 0 ? `Our Product vs ${competitorCount} competitors` : 'Product Comparison';
    },
    keyMetricExtractor: (d) => {
      const featureCount = Array.isArray(d?.features) ? d.features.length : 0;
      return featureCount > 0 ? `${featureCount} features compared` : null;
    },
  },
  market_data: {
    icon: 'BarChart3',
    label: 'Market Data',
    headlineExtractor: (d) => firstSentence(d?.summary),
    keyMetricExtractor: (d) => {
      const firstMetric = Array.isArray(d?.metrics) && d.metrics.length > 0 ? d.metrics[0] : null;
      return firstMetric ? `${firstMetric.label}: ${firstMetric.value}` : null;
    },
  },
  persona_profile: {
    icon: 'UserCircle',
    label: 'User Personas',
    headlineExtractor: (d) => {
      const first = Array.isArray(d?.personas) && d.personas.length > 0 ? d.personas[0] : null;
      return first ? `${first.name} — ${first.role}` : 'User Personas';
    },
    keyMetricExtractor: (d) => {
      const count = Array.isArray(d?.personas) ? d.personas.length : 0;
      return count > 0 ? `${count} persona${count > 1 ? 's' : ''}` : null;
    },
  },
  journey_map: {
    icon: 'Route',
    label: 'User Journey',
    headlineExtractor: (d) => {
      const name = d?.persona?.name;
      return name ? `${name}'s journey` : 'User Journey';
    },
    keyMetricExtractor: (d) => {
      const count = Array.isArray(d?.stages) ? d.stages.length : 0;
      return count > 0 ? `${count} stages` : null;
    },
  },
  swot_analysis: {
    icon: 'Grid3x3',
    label: 'SWOT Analysis',
    headlineExtractor: (d) => d?.title ?? 'SWOT Analysis',
    keyMetricExtractor: (d) => {
      const s = Array.isArray(d?.strengths) ? d.strengths.length : 0;
      const w = Array.isArray(d?.weaknesses) ? d.weaknesses.length : 0;
      const o = Array.isArray(d?.opportunities) ? d.opportunities.length : 0;
      const t = Array.isArray(d?.threats) ? d.threats.length : 0;
      return `S:${s} W:${w} O:${o} T:${t}`;
    },
  },
  product_validation: {
    icon: 'CheckCircle',
    label: 'Validation Scorecard',
    headlineExtractor: (d) => d?.overallVerdict ?? 'Validation Result',
    keyMetricExtractor: (d) => {
      const score = d?.overallScore;
      return typeof score === 'number' ? `${score}/100` : null;
    },
  },
  pm_synthesis: {
    icon: 'Star',
    label: 'Executive Summary',
    headlineExtractor: (d) => firstSentence(d?.keyFinding ?? d?.summary),
    keyMetricExtractor: (d) => {
      const actions = Array.isArray(d?.actionItems) ? d.actionItems.length : (Array.isArray(d?.keyActions) ? d.keyActions.length : 0);
      return actions > 0 ? `${actions} action items` : null;
    },
  },
  wireframe: {
    icon: 'Layout',
    label: 'Wireframe',
    headlineExtractor: (d) => d?.pageName ?? 'Wireframe',
    keyMetricExtractor: (d) => d?.deviceType ?? null,
  },
  data_chart: {
    icon: 'LineChart',
    label: 'Chart',
    headlineExtractor: (d) => d?.title ?? 'Chart',
    keyMetricExtractor: (d) => {
      const type = d?.chartType ?? '';
      const count = Array.isArray(d?.data) ? d.data.length : 0;
      return count > 0 ? `${type} · ${count} points` : type || null;
    },
  },
  flowchart: {
    icon: 'GitBranch',
    label: 'System Architecture',
    headlineExtractor: (d) => d?.title ?? 'System Architecture',
    keyMetricExtractor: (d) => {
      const count = d?.nodeCount;
      return typeof count === 'number' ? `${count} nodes` : null;
    },
  },
  erd_diagram: {
    icon: 'Database',
    label: 'Data Model',
    headlineExtractor: (d) => d?.title ?? 'Data Model',
    keyMetricExtractor: (d) => {
      const count = d?.tableCount;
      return typeof count === 'number' ? `${count} tables` : null;
    },
  },
  agent_summary: {
    icon: 'Sparkles',
    label: 'Summary',
    headlineExtractor: (d) => d?.headline ?? 'Agent Summary',
    keyMetricExtractor: (d) => {
      const count = d?.deliverableCount;
      return typeof count === 'number' ? `${count} deliverables` : null;
    },
  },
  validation_report: {
    icon: 'CheckCircle2',
    label: 'Market Validation',
    headlineExtractor: (d: any) => d?.overallLabel ? `Score: ${d.overallScore}/10 — ${d.overallLabel}` : 'Market Validation',
    keyMetricExtractor: (d: any) => `${d?.evidenceStats?.totalResults ?? 0} evidence items from ${d?.evidenceStats?.sourcesWithResults ?? 0} sources`,
  },
  generic_result: {
    icon: 'FileText',
    label: 'Result',
    headlineExtractor: () => 'View details',
    keyMetricExtractor: () => null,
  },
  intent_integration: {
    icon: 'Zap',
    label: 'Integration',
    headlineExtractor: (d) => d?.integrationName ?? 'Integration Detected',
    keyMetricExtractor: () => null,
  },
  cross_project_link: {
    icon: 'Link',
    label: 'Cross-Project',
    headlineExtractor: (d) => d?.referencedProjectName ?? 'Related Project',
    keyMetricExtractor: () => null,
  },
  agent_thinking: {
    icon: 'Brain',
    label: 'Thinking',
    headlineExtractor: () => 'Agent is processing...',
    keyMetricExtractor: () => null,
  },
  business_model_canvas: {
    icon: 'LayoutGrid',
    label: 'Business Model Canvas',
    headlineExtractor: (d) => d?.title ?? 'Business Model Canvas',
    keyMetricExtractor: (d) => {
      const blocks = ['keyPartners', 'keyActivities', 'valuePropositions', 'customerRelationships', 'customerSegments', 'keyResources', 'channels', 'costStructure', 'revenueStreams'];
      const filled = blocks.filter(k => d?.[k]).length;
      return `${filled}/9 blocks`;
    },
  },
  monetization_analysis: {
    icon: 'DollarSign',
    label: 'Monetization',
    headlineExtractor: (d) => firstSentence(d?.summary),
    keyMetricExtractor: (d) => {
      const tiers = Array.isArray(d?.pricingTiers) ? d.pricingTiers.length : 0;
      return tiers > 0 ? `${tiers} pricing tiers` : null;
    },
  },
};
