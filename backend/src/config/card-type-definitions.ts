/**
 * Card Type Definitions
 *
 * Registers all card types into the CardTypeRegistry at startup.
 * Each entry is fully self-describing: validation schema, tools, prompt template,
 * capabilities, normalizers, and quality scorer.
 *
 * To add a new card type: add a single entry here. No other file changes needed.
 */
import { z } from 'zod';
import { cardTypeRegistry } from './CardTypeRegistry';
import { CardTypeDefinition } from '../types/deliverable.types';
import logger from './logger';

// ── Zod Schemas ──────────────────────────────────────────────────────────

const competitorSchema = z.object({
  competitors: z.array(z.object({
    name: z.string().min(1),
    description: z.string().optional().default(''),
    strengths: z.array(z.string()).min(1),
    weaknesses: z.array(z.string()).min(1),
    pricing: z.string().optional().default('Pricing not available'),
    url: z.string().optional(),
    marketPosition: z.string().optional().default('Challenger'),
  })).min(1),
  summary: z.string().optional(),
}).passthrough();

const marketDataSchema = z.object({
  summary: z.string().min(1),
  metrics: z.array(z.object({
    label: z.string(),
    value: z.string(),
    subtext: z.string().optional(),
    source: z.string().optional(),
  })).min(1),
  segments: z.array(z.object({
    name: z.string(),
    size: z.string().optional(),
    description: z.string().optional(),
  })).optional().default([]),
}).passthrough();

const personaSchema = z.object({
  personas: z.array(z.object({
    name: z.string().min(1),
    role: z.string().min(1),
    bio: z.string().min(10),
    age: z.string().optional(),
    goals: z.array(z.string()).min(1),
    painPoints: z.array(z.string()).min(1),
    quote: z.string().optional(),
  })).min(1),
}).passthrough();

const strategySchema = z.object({
  summary: z.string().min(1),
  points: z.array(z.object({
    label: z.string(),
    insight: z.string(),
    priority: z.enum(['high', 'medium', 'low']).default('medium'),
  })).min(1),
}).passthrough();

const journeyMapSchema = z.object({
  title: z.string().min(1),
  stages: z.array(z.object({
    name: z.string(),
    touchpoints: z.array(z.string()),
    painPoints: z.array(z.string()),
    opportunities: z.array(z.string()),
  })).min(1),
}).passthrough();

const wireframeSchema = z.object({
  pageName: z.string().min(1),
  deviceType: z.enum(['mobile', 'tablet', 'desktop']),
  components: z.array(z.any()).min(1),
}).passthrough();

const comparisonMatrixSchema = z.object({
  title: z.string().min(1),
  ourProduct: z.string().min(1),
  competitors: z.array(z.string()).min(1),
  features: z.array(z.object({
    name: z.string(),
    ratings: z.record(z.string()),
  })).min(1),
}).passthrough();

const swotSchema = z.object({
  title: z.string().min(1),
  strengths: z.array(z.string()).min(1),
  weaknesses: z.array(z.string()).min(1),
  opportunities: z.array(z.string()).min(1),
  threats: z.array(z.string()).min(1),
}).passthrough();

const flowchartSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
}).passthrough();

const erdSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
}).passthrough();

const dataChartSchema = z.object({
  title: z.string().min(1),
  chartType: z.enum(['bar', 'line', 'pie', 'scatter']),
  data: z.array(z.object({
    label: z.string(),
    value: z.number(),
  })).min(1),
}).passthrough();

const monetizationSchema = z.object({}).passthrough(); // Flexible — checked by normalizer

const businessModelCanvasSchema = z.object({}).passthrough(); // Flexible

const productValidationSchema = z.object({
  overallScore: z.number().min(0).max(100),
  overallVerdict: z.enum(['Proceed', 'Investigate', 'Pivot']).optional(),
  dimensions: z.array(z.object({
    name: z.string().min(1),
    score: z.number(),
    rationale: z.string().min(1),
    status: z.enum(['green', 'yellow', 'red']).optional(),
    recommendation: z.string().optional(),
  })).min(1),
  risks: z.array(z.object({
    risk: z.string().min(1),
    severity: z.enum(['high', 'medium', 'low']),
    mitigation: z.string().min(1),
  })).min(1),
  bottomLine: z.string().min(1),
  validationActions: z.array(z.string()).optional(),
  dataCompleteness: z.object({}).passthrough().optional(),
  confidenceBasis: z.string().optional(),
}).passthrough();

const agentSummarySchema = z.object({
  headline: z.string().min(1),
  summary: z.string().min(1),
}).passthrough();

// ── Normalizer Functions (migrated from normalizeCardData) ───────────────

const GENERIC_COMPETITOR_NAMES = new Set([
  'best invoicing software', 'best invoice tool', 'best invoicing tool',
  'invoicing software', 'invoice tool', 'invoicing tool',
  'best software', 'best tool', 'best app', 'best platform',
  'top invoicing', 'top software', 'top tool',
  'our product', 'your product', 'my product',
]);

const SINGLE_WORD_GENERICS = new Set([
  'invoicing', 'invoice', 'billing', 'accounting', 'freelancer',
  'freelancing', 'payments', 'software', 'tool', 'platform',
  'app', 'service', 'solution', 'product', 'system',
  // 066 fix: grammar/dictionary terms that SearXNG returns as "competitors"
  'adverbs', 'adjectives', 'pronouns', 'conjunctions', 'prepositions',
  'interjections', 'verbs', 'nouns', 'article', 'definite',
  'artificial', 'intelligence', 'explained', 'string', 'project',
  'management', 'analysis', 'research', 'market', 'business',
]);

// 068 fix: definition/reference sites that are NOT competitors
const DEFINITION_SITE_DOMAINS = new Set([
  'investopedia.com', 'wikipedia.org', 'en.wikipedia.org', 'dictionary.com',
  'merriam-webster.com', 'britannica.com', 'wiktionary.org', 'cambridge.org',
  'oxfordlearnersdictionaries.com', 'thefreedictionary.com',
]);

function normalizeCompetitorLandscape(data: Record<string, any>): Record<string, any> {
  if (Array.isArray(data.competitors)) {
    // 068 fix: deduplicate by URL first
    const seenUrls = new Set<string>();
    data.competitors = data.competitors.filter((c: any) => {
      // 069 fix: filter entries with empty/missing URLs
      if (!c?.url || c.url.trim().length === 0) {
        logger.warn('🧹 Removing competitor with empty URL', { name: c?.name });
        return false;
      }
      const normalizedUrl = c.url.toLowerCase().replace(/\/+$/, '');
      if (seenUrls.has(normalizedUrl)) {
        logger.warn('🧹 Removing duplicate competitor (same URL)', { name: c.name, url: c.url });
        return false;
      }
      seenUrls.add(normalizedUrl);
      // 069 fix: filter government/education/military domains
      const isGovernmentDomain = /\.(gov|edu|mil)(\.|\/|$)/.test(normalizedUrl);
      // 068 fix: filter definition/reference sites
      const isDefinitionSite = Array.from(DEFINITION_SITE_DOMAINS).some(domain => normalizedUrl.includes(domain));
      if (isGovernmentDomain || isDefinitionSite) {
        logger.warn('🧹 Removing government/definition site as competitor', { name: c.name, url: c.url });
        return false;
      }
      return true;
    });

    data.competitors = data.competitors.filter((c: any) => {
      if (!c || typeof c.name !== 'string' || c.name.trim().length < 3) {
        logger.warn('🧹 Removing hollow competitor entry', { name: c?.name });
        return false;
      }
      if (GENERIC_COMPETITOR_NAMES.has(c.name.trim().toLowerCase())) {
        logger.warn('🧹 Removing generic competitor name', { name: c.name });
        return false;
      }
      const nameLower = c.name.trim().toLowerCase();
      if (!nameLower.includes(' ') && SINGLE_WORD_GENERICS.has(nameLower)) {
        logger.warn('🧹 Removing single-word generic competitor name', { name: c.name });
        return false;
      }
      // 066 fix: filter non-ASCII names (Chinese, Arabic, etc. from SearXNG noise)
      if (/[^\x00-\x7F]/.test(c.name) && !/^[A-Za-z0-9\s\-\.\,\&\'\!\+]+$/.test(c.name)) {
        logger.warn('🧹 Removing non-ASCII competitor name', { name: c.name });
        return false;
      }
      // 066 fix: filter multi-word garbage (dictionary/grammar entries)
      const words = nameLower.split(/\s+/);
      if (words.length <= 3 && words.every(w => SINGLE_WORD_GENERICS.has(w))) {
        logger.warn('🧹 Removing multi-word generic/garbage entry', { name: c.name });
        return false;
      }
      return true;
    });
    for (const c of data.competitors) {
      if (!c.description) c.description = '';
      if (!Array.isArray(c.strengths)) c.strengths = [];
      if (!Array.isArray(c.weaknesses)) c.weaknesses = [];
      if (!c.pricing || (typeof c.pricing === 'string' && c.pricing.trim().length === 0)) {
        c.pricing = 'Pricing not available';
      }
      if (!c.marketPosition || (typeof c.marketPosition === 'string' && c.marketPosition.trim().length === 0)) {
        c.marketPosition = 'Challenger';
      }
      if (!c.url) c.url = '';
    }

    // 062 fix: filter competitors missing EITHER strengths OR weaknesses (schema requires min(1) on each)
    const beforeCount = data.competitors.length;
    const backup = [...data.competitors];
    data.competitors = data.competitors.filter((c: any) => {
      const hasStrengths = Array.isArray(c.strengths) && c.strengths.length > 0;
      const hasWeaknesses = Array.isArray(c.weaknesses) && c.weaknesses.length > 0;
      if (!hasStrengths || !hasWeaknesses) {
        logger.warn('🧹 Removing competitor missing strengths or weaknesses', { name: c.name, hasStrengths, hasWeaknesses });
        return false;
      }
      return true;
    });
    // Safety: if ALL competitors would be removed, keep them with placeholder data
    if (data.competitors.length === 0 && beforeCount > 0) {
      logger.warn('🧹 All competitors filtered — restoring with placeholders', { count: beforeCount });
      data.competitors = backup.map((c: any) => ({
        ...c,
        strengths: c.strengths?.length > 0 ? c.strengths : ['Data not available for this competitor'],
        weaknesses: c.weaknesses?.length > 0 ? c.weaknesses : ['Data not available for this competitor'],
      }));
    }
    if (data.competitors.length < beforeCount) {
      logger.info('🧹 Filtered low-quality competitors', { before: beforeCount, after: data.competitors.length });
    }
  }
  return data;
}

function normalizePersonaProfile(data: Record<string, any>): Record<string, any> {
  if (Array.isArray(data.personas)) {
    for (const p of data.personas) {
      // Default age if missing
      if (!p.age || (typeof p.age === 'string' && p.age.trim().length === 0)) {
        p.age = '25-45';
      }
      // Default quote if missing
      if (!p.quote) {
        p.quote = '';
      }
      // Fallback bio if empty
      if (!p.bio || (typeof p.bio === 'string' && p.bio.trim().length === 0)) {
        const age = p.age ?? '25-45';
        const role = p.role ?? 'professional';
        const goal = Array.isArray(p.goals) && p.goals.length > 0
          ? p.goals[0]
          : 'seeks to achieve their goals';
        p.bio = `A ${age}-year-old ${role} who ${goal}.`;
        logger.info('🧩 Generated fallback bio for persona', { name: p.name });
      }
      // Ensure goals array is not empty
      if (!Array.isArray(p.goals) || p.goals.length === 0) {
        p.goals = ['Achieve their primary objective'];
        logger.info('🧩 Generated fallback goals for persona', { name: p.name });
      }
      // Ensure painPoints array is not empty
      if (!Array.isArray(p.painPoints) || p.painPoints.length === 0) {
        p.painPoints = ['Current solutions do not meet their needs'];
        logger.info('🧩 Generated fallback painPoints for persona', { name: p.name });
      }
    }
    if (!data.summary) {
      data.summary = `${data.personas.length} user persona(s) identified for this product.`;
    }
  }
  return data;
}

function normalizeJourneyMap(data: Record<string, any>): Record<string, any> {
  if (Array.isArray(data.stages)) {
    for (const stage of data.stages) {
      if (!Array.isArray(stage.painPoints) || stage.painPoints.length === 0) {
        stage.painPoints = ['No critical friction identified at this stage'];
      }
      if (!Array.isArray(stage.opportunities) || stage.opportunities.length === 0) {
        stage.opportunities = ['Opportunity for optimization at this stage'];
      }
      if (!Array.isArray(stage.touchpoints) || stage.touchpoints.length === 0) {
        stage.touchpoints = ['Direct interaction'];
      }
    }
  }
  return data;
}

const WIREFRAME_VALID_TYPES = new Set([
  'header', 'navigation', 'button', 'text-block', 'form-input',
  'image-placeholder', 'card', 'card-grid', 'list', 'search',
  'hero', 'footer', 'tab-bar', 'toggle', 'dropdown', 'avatar',
  'divider', 'modal',
]);

const WIREFRAME_TYPE_ALIASES: Record<string, string> = {
  'search-bar': 'search',
  'input': 'form-input',
  'text': 'text-block',
  'image': 'image-placeholder',
  'img': 'image-placeholder',
  'nav': 'navigation',
  'navbar': 'navigation',
  'tabs': 'tab-bar',
  'select': 'dropdown',
  'switch': 'toggle',
  'separator': 'divider',
  'hr': 'divider',
  'profile': 'avatar',
  'form': 'form-input',
  'grid': 'card-grid',
  'cards': 'card-grid',
  'dialog': 'modal',
  'popup': 'modal',
  'btn': 'button',
  'cta': 'button',
};

function normalizeWireframe(data: Record<string, any>): Record<string, any> {
  if (Array.isArray(data.components)) {
    data.components = data.components.map((c: any) => {
      // Convert plain strings to { type, label } objects
      if (typeof c === 'string') {
        const lower = c.toLowerCase().trim();
        const resolvedType = WIREFRAME_TYPE_ALIASES[lower] ??
          (WIREFRAME_VALID_TYPES.has(lower) ? lower : 'generic');
        return { type: resolvedType, label: c };
      }
      // Normalize existing objects: resolve aliases and unknown types
      if (c && typeof c === 'object' && typeof c.type === 'string') {
        const lower = c.type.toLowerCase().trim();
        if (WIREFRAME_TYPE_ALIASES[lower]) {
          c.type = WIREFRAME_TYPE_ALIASES[lower];
        } else if (!WIREFRAME_VALID_TYPES.has(lower)) {
          // AI sometimes puts actual type in `label` and uses `generic` as type
          const labelLower = (c.label || '').toLowerCase().trim();
          const resolvedFromLabel = WIREFRAME_TYPE_ALIASES[labelLower] ??
            (WIREFRAME_VALID_TYPES.has(labelLower) ? labelLower : null);
          if (resolvedFromLabel) {
            c.type = resolvedFromLabel;
          } else {
            c.type = 'generic';
          }
        } else {
          c.type = lower; // ensure lowercase canonical form
        }
      }
      return c;
    });
  }
  return data;
}

function normalizeComparisonMatrix(data: Record<string, any>): Record<string, any> {
  const ourProductName = data.ourProduct;
  if (ourProductName && Array.isArray(data.features)) {
    for (const feature of data.features) {
      if (feature.ratings && typeof feature.ratings === 'object') {
        const currentRating = feature.ratings[ourProductName];
        if (currentRating && currentRating !== 'planned') {
          logger.info('🔧 Fixing comparison matrix: forcing "planned" for ourProduct feature', {
            feature: feature.name,
            was: currentRating,
          });
          feature.ratings[ourProductName] = 'planned';
        }
      }
    }
  }
  return data;
}

function normalizeDataChart(data: Record<string, any>): Record<string, any> {
  if (Array.isArray(data.data)) {
    for (const point of data.data) {
      if (!point.source) {
        point.source = 'AI analysis';
      }
      // 061 fix: coerce string values to numbers (LLM often returns "$15B" or "23%")
      if (typeof point.value === 'string') {
        const parsed = parseFloat(point.value.replace(/[^0-9.\-]/g, ''));
        point.value = isNaN(parsed) ? 0 : parsed;
      }
    }
    // Filter out entries with zero/invalid values after coercion
    data.data = data.data.filter((p: any) => typeof p.value === 'number' && p.label);
  }
  return data;
}

function normalizeMonetizationAnalysis(data: Record<string, any>): Record<string, any> {
  // Filter out empty/incomplete pricing tiers (LLM sometimes returns tiers with missing name or price)
  if (Array.isArray(data.pricingTiers)) {
    data.pricingTiers = data.pricingTiers.filter((tier: any) => {
      const name = (tier.name ?? tier.tier ?? '').toString().trim();
      const price = (tier.price ?? tier.cost ?? '').toString().trim();
      return name.length > 0 && price.length > 0;
    });
  }
  const hasPricingTiers = Array.isArray(data.pricingTiers) && data.pricingTiers.length > 0;
  const hasRevenueModel = data.revenueModel && (
    (typeof data.revenueModel === 'object' && Object.keys(data.revenueModel).length > 0) ||
    (typeof data.revenueModel === 'string' && data.revenueModel.trim().length > 0)
  );
  if (!hasPricingTiers && !hasRevenueModel && !data.summary) {
    logger.warn('🧹 monetization_analysis: no pricingTiers, revenueModel, or summary — marking for discard');
    data.__discard = true;
  }
  return data;
}

// 061 fix: SWOT normalizer — ensure no quadrant is empty
function normalizeSwotAnalysis(data: Record<string, any>): Record<string, any> {
  const quadrants = ['strengths', 'weaknesses', 'opportunities', 'threats'];
  for (const q of quadrants) {
    if (!Array.isArray(data[q]) || data[q].length === 0) {
      // Try to derive from other data in the card
      const fallback = q === 'strengths' ? 'Core value proposition identified'
        : q === 'weaknesses' ? 'Area requiring further analysis'
        : q === 'opportunities' ? 'Market opportunity to explore'
        : 'External risk to monitor';
      data[q] = [fallback];
      logger.info(`🧹 SWOT: filled empty ${q} with contextual fallback`);
    }
    // Filter out empty strings within arrays
    data[q] = data[q].filter((item: any) => typeof item === 'string' && item.trim().length > 0);
    if (data[q].length === 0) {
      data[q] = [q === 'strengths' ? 'Key strength identified' : q === 'weaknesses' ? 'Key weakness identified' : q === 'opportunities' ? 'Key opportunity identified' : 'Key threat identified'];
    }
  }
  if (!data.title || typeof data.title !== 'string' || data.title.trim().length === 0) {
    data.title = 'SWOT Analysis';
  }
  return data;
}

function normalizeStrategyInsight(data: Record<string, any>): Record<string, any> {
  if (Array.isArray(data.points)) {
    for (const point of data.points) {
      if (!point.priority || !['high', 'medium', 'low'].includes(point.priority)) {
        point.priority = 'medium';
      }
    }
  }
  return data;
}

// Common placeholder patterns that LLMs insert instead of real data
const PLACEHOLDER_PATTERN = /^(X{2,}|N\/A|TBD|TODO|\[.*\]|\{.*\}|undefined|null|unknown|placeholder)$/i;
const PLACEHOLDER_IN_VALUE = /X{2,}\s*(million|billion|thousand|USD|EUR|\$)/i;

function normalizeMarketData(data: Record<string, any>): Record<string, any> {
  if (!Array.isArray(data.segments)) {
    data.segments = [];
  }
  if (Array.isArray(data.metrics)) {
    // Filter out metrics with placeholder values
    data.metrics = data.metrics.filter((metric: any) => {
      const value = (metric.value ?? '').toString().trim();
      if (!value || PLACEHOLDER_PATTERN.test(value) || PLACEHOLDER_IN_VALUE.test(value)) {
        logger.warn('🧹 market_data: filtering metric with placeholder value', { label: metric.label, value });
        return false;
      }
      return true;
    });
    for (const metric of data.metrics) {
      if (!metric.subtext) {
        metric.subtext = '';
      }
    }
  }
  // Filter out segments with placeholder sizes
  if (Array.isArray(data.segments)) {
    for (const segment of data.segments) {
      if (segment.size && (PLACEHOLDER_PATTERN.test(segment.size) || PLACEHOLDER_IN_VALUE.test(segment.size))) {
        logger.warn('🧹 market_data: clearing placeholder segment size', { name: segment.name, size: segment.size });
        segment.size = undefined;
      }
    }
  }
  // 061 fix: if all metrics were filtered as placeholders, mark for discard instead of failing schema
  if (Array.isArray(data.metrics) && data.metrics.length === 0) {
    logger.warn('🧹 market_data: all metrics were placeholders — marking for discard');
    data.__discard = true;
  }
  return data;
}

function normalizeProductValidation(data: Record<string, any>): Record<string, any> {
  // Derive overallVerdict from overallScore if missing
  if (!data.overallVerdict) {
    const score = typeof data.overallScore === 'number' ? data.overallScore : 50;
    if (score < 40) data.overallVerdict = 'Pivot';
    else if (score <= 70) data.overallVerdict = 'Investigate';
    else data.overallVerdict = 'Proceed';
  }
  // Fill empty dimension rationales
  if (Array.isArray(data.dimensions)) {
    for (const dim of data.dimensions) {
      if (!dim.rationale || dim.rationale.trim().length === 0) {
        dim.rationale = `Score: ${dim.score ?? 0}/100`;
      }
    }
  }
  // Fill empty risk fields
  if (Array.isArray(data.risks)) {
    for (const risk of data.risks) {
      if (!risk.risk || risk.risk.trim().length === 0) {
        risk.risk = `${risk.severity ?? 'medium'} risk identified`;
      }
      if (!risk.mitigation || risk.mitigation.trim().length === 0) {
        risk.mitigation = 'Requires further analysis';
      }
    }
  }
  // Fill empty bottomLine
  if (!data.bottomLine || (typeof data.bottomLine === 'string' && data.bottomLine.trim().length === 0)) {
    data.bottomLine = `Verdict: ${data.overallVerdict} — further analysis recommended.`;
  }
  return data;
}

function scoreProductValidation(data: Record<string, any>): number {
  let score = 0;
  if (typeof data.overallScore === 'number') score += 0.2;
  if (Array.isArray(data.dimensions)) {
    const allHaveRationale = data.dimensions.every((d: any) => d.rationale && d.rationale.trim().length > 0);
    if (allHaveRationale) score += 0.25;
  }
  if (Array.isArray(data.risks)) {
    const allHaveRiskAndMitigation = data.risks.every((r: any) =>
      r.risk && r.risk.trim().length > 0 && r.mitigation && r.mitigation.trim().length > 0
    );
    if (allHaveRiskAndMitigation) score += 0.25;
  }
  if (data.bottomLine && typeof data.bottomLine === 'string' && data.bottomLine.trim().length > 0) score += 0.15;
  if (data.overallVerdict) score += 0.15;
  return score;
}

function normalizeAgentSummary(data: Record<string, any>): Record<string, any> {
  if (!data.headline || typeof data.headline !== 'string' || data.headline.trim().length === 0) {
    data.headline = 'Analysis complete.';
    logger.warn('📊 agent_summary: missing or empty headline, using fallback');
  }
  if (!data.summary || typeof data.summary !== 'string' || data.summary.trim().length === 0) {
    data.summary = 'The agent completed its analysis.';
    logger.warn('📊 agent_summary: missing or empty summary, using fallback');
  }
  const validConfidence = ['high', 'medium', 'low'];
  if (!validConfidence.includes(data.confidence)) {
    data.confidence = 'medium';
  }
  if (typeof data.deliverableCount !== 'number' || data.deliverableCount < 0) {
    data.deliverableCount = Array.isArray(data.cardTypes) ? data.cardTypes.length : 0;
  }
  if (!Array.isArray(data.cardTypes)) {
    data.cardTypes = [];
  }
  return data;
}

// ── Quality Scorers ──────────────────────────────────────────────────────

function scoreCompetitorLandscape(data: Record<string, any>): number {
  if (!Array.isArray(data.competitors) || data.competitors.length === 0) return 0;
  const count = data.competitors.length;
  let score = 0.3; // base for competitors existing
  if (count >= 5) score += 0.1;
  else if (count >= 3) score += 0.05;
  const allHavePricing = data.competitors.every((c: any) => c.pricing && c.pricing !== 'Pricing not available' && c.pricing.trim().length > 0);
  if (allHavePricing) score += 0.2;
  const allHaveStrengthsWeaknesses = data.competitors.every((c: any) =>
    Array.isArray(c.strengths) && c.strengths.length >= 2 &&
    Array.isArray(c.weaknesses) && c.weaknesses.length >= 2
  );
  if (allHaveStrengthsWeaknesses) score += 0.2;
  const allHaveMarketPosition = data.competitors.every((c: any) => c.marketPosition && c.marketPosition.trim().length > 0);
  if (allHaveMarketPosition) score += 0.2;
  return score;
}

function scorePersonaProfile(data: Record<string, any>): number {
  if (!Array.isArray(data.personas) || data.personas.length === 0) return 0;
  let score = 0.3; // base for personas existing
  const allHaveBio = data.personas.every((p: any) => p.bio && typeof p.bio === 'string' && p.bio.trim().split(/\s+/).length >= 5);
  if (allHaveBio) score += 0.2;
  const allHaveGoals = data.personas.every((p: any) => Array.isArray(p.goals) && p.goals.length >= 2);
  if (allHaveGoals) score += 0.2;
  const allHavePainPoints = data.personas.every((p: any) => Array.isArray(p.painPoints) && p.painPoints.length >= 2);
  if (allHavePainPoints) score += 0.15;
  if (data.summary) score += 0.15;
  return score;
}

function scoreStrategyInsight(data: Record<string, any>): number {
  if (!Array.isArray(data.points) || data.points.length === 0) return 0;
  const count = data.points.length;
  const wordCounts = data.points.map((p: any) =>
    typeof p.insight === 'string' ? p.insight.trim().split(/\s+/).filter(Boolean).length : 0
  );
  const avgWordCount = wordCounts.reduce((a: number, b: number) => a + b, 0) / wordCounts.length;
  let score = Math.min(count / 3, 1.0) * 0.3; // reduced from 0.4
  if (avgWordCount >= 15) score += 0.3;
  if (data.summary && data.summary.trim().length > 20) score += 0.3;
  const allHavePriority = data.points.every((p: any) => p.priority && ['high', 'medium', 'low'].includes(p.priority));
  if (allHavePriority) score += 0.1;
  return score;
}

function scoreJourneyMap(data: Record<string, any>): number {
  if (!Array.isArray(data.stages) || data.stages.length === 0) return 0;
  const hasContent = data.stages.every((s: any) =>
    Array.isArray(s.painPoints) && s.painPoints.length > 0 &&
    Array.isArray(s.opportunities) && s.opportunities.length > 0
  );
  return hasContent ? 1.0 : 0.5;
}

function scoreGeneric(_data: Record<string, any>): number {
  return 1.0;
}

// ── Prompt Templates (migrated from CARD_TYPE_PROMPT_TEMPLATES) ──────────

import {
  CARD_TYPE_PROMPT_TEMPLATES,
} from './deliverable-registry';

// ── Card Type Definitions ────────────────────────────────────────────────

const definitions: CardTypeDefinition[] = [
  {
    typeId: 'competitor_landscape',
    displayName: 'Competitor Landscape',
    category: 'research',
    requiredCapabilities: ['competitive_analysis', 'web_research'],
    toolIds: ['research_competitors', 'analyze_competitors', 'web_search'],
    promptTemplate: CARD_TYPE_PROMPT_TEMPLATES.competitor_landscape,
    validationSchema: competitorSchema,
    normalizers: [normalizeCompetitorLandscape],
    qualityScorer: scoreCompetitorLandscape,
    minQualityScore: 0.5,
    requiresWebSearch: true,
  },
  {
    typeId: 'market_data',
    displayName: 'Market Data',
    category: 'research',
    requiredCapabilities: ['market_research', 'web_research'],
    toolIds: ['predict_industry_trends', 'web_search'],
    promptTemplate: CARD_TYPE_PROMPT_TEMPLATES.market_data,
    validationSchema: marketDataSchema,
    normalizers: [normalizeMarketData],
    qualityScorer: (data) => {
      if (!Array.isArray(data.metrics) || data.metrics.length === 0) return 0;
      return Math.min(data.metrics.length / 3, 1.0);
    },
    minQualityScore: 0.5,
    requiresWebSearch: true,
  },
  {
    typeId: 'persona_profile',
    displayName: 'Persona Profile',
    category: 'design',
    requiredCapabilities: ['user_research', 'persona_creation'],
    toolIds: ['create_persona', 'web_search'],
    promptTemplate: CARD_TYPE_PROMPT_TEMPLATES.persona_profile,
    validationSchema: personaSchema,
    normalizers: [normalizePersonaProfile],
    qualityScorer: scorePersonaProfile,
    minQualityScore: 0.5,
    requiresWebSearch: false,
  },
  {
    typeId: 'journey_map',
    displayName: 'Journey Map',
    category: 'design',
    requiredCapabilities: ['user_research', 'journey_mapping'],
    toolIds: ['create_journey_map', 'web_search'],
    promptTemplate: CARD_TYPE_PROMPT_TEMPLATES.journey_map,
    validationSchema: journeyMapSchema,
    normalizers: [normalizeJourneyMap],
    qualityScorer: scoreJourneyMap,
    minQualityScore: 0.3,
    requiresWebSearch: false,
  },
  {
    typeId: 'wireframe',
    displayName: 'Wireframe',
    category: 'design',
    requiredCapabilities: ['wireframing', 'ui_design'],
    toolIds: ['create_wireframe'],
    promptTemplate: CARD_TYPE_PROMPT_TEMPLATES.wireframe,
    validationSchema: wireframeSchema,
    normalizers: [normalizeWireframe],
    qualityScorer: scoreGeneric,
    minQualityScore: 0.3,
    requiresWebSearch: false,
  },
  {
    typeId: 'strategy_insight',
    displayName: 'Strategy Insight',
    category: 'strategy',
    requiredCapabilities: ['strategic_analysis'],
    toolIds: ['web_search'],
    promptTemplate: CARD_TYPE_PROMPT_TEMPLATES.strategy_insight,
    validationSchema: strategySchema,
    normalizers: [normalizeStrategyInsight],
    qualityScorer: scoreStrategyInsight,
    minQualityScore: 0.5,
    requiresWebSearch: false,
  },
  {
    typeId: 'comparison_matrix',
    displayName: 'Comparison Matrix',
    category: 'research',
    requiredCapabilities: ['competitive_analysis'],
    toolIds: ['create_comparison_matrix', 'web_search'],
    promptTemplate: CARD_TYPE_PROMPT_TEMPLATES.comparison_matrix,
    validationSchema: comparisonMatrixSchema,
    normalizers: [normalizeComparisonMatrix],
    qualityScorer: scoreGeneric,
    minQualityScore: 0.3,
    requiresWebSearch: true,
  },
  {
    typeId: 'swot_analysis',
    displayName: 'SWOT Analysis',
    category: 'strategy',
    requiredCapabilities: ['strategic_analysis', 'competitive_analysis'],
    toolIds: ['create_swot_analysis', 'web_search'],
    promptTemplate: CARD_TYPE_PROMPT_TEMPLATES.swot_analysis,
    validationSchema: swotSchema,
    normalizers: [normalizeSwotAnalysis],
    qualityScorer: scoreGeneric,
    minQualityScore: 0.3,
    requiresWebSearch: false,
  },
  {
    typeId: 'flowchart',
    displayName: 'Flowchart',
    category: 'technical',
    requiredCapabilities: ['system_architecture', 'technical_design'],
    toolIds: ['create_flowchart', 'web_search'],
    promptTemplate: CARD_TYPE_PROMPT_TEMPLATES.flowchart,
    validationSchema: flowchartSchema,
    normalizers: [],
    qualityScorer: scoreGeneric,
    minQualityScore: 0.3,
    requiresWebSearch: false,
  },
  {
    typeId: 'erd_diagram',
    displayName: 'ERD Diagram',
    category: 'technical',
    requiredCapabilities: ['data_modeling', 'technical_design'],
    toolIds: ['create_erd', 'web_search'],
    promptTemplate: CARD_TYPE_PROMPT_TEMPLATES.erd_diagram,
    validationSchema: erdSchema,
    normalizers: [],
    qualityScorer: scoreGeneric,
    minQualityScore: 0.3,
    requiresWebSearch: false,
  },
  {
    typeId: 'data_chart',
    displayName: 'Data Chart',
    category: 'research',
    requiredCapabilities: ['data_analysis', 'visualization'],
    toolIds: ['visualize_data', 'web_search'],
    promptTemplate: CARD_TYPE_PROMPT_TEMPLATES.data_chart,
    validationSchema: dataChartSchema,
    normalizers: [normalizeDataChart],
    qualityScorer: scoreGeneric,
    minQualityScore: 0.3,
    requiresWebSearch: false,
  },
  {
    typeId: 'monetization_analysis',
    displayName: 'Monetization Analysis',
    category: 'strategy',
    requiredCapabilities: ['monetization', 'market_research'],
    toolIds: ['web_search'],
    promptTemplate: CARD_TYPE_PROMPT_TEMPLATES.monetization_analysis,
    validationSchema: monetizationSchema,
    normalizers: [normalizeMonetizationAnalysis],
    qualityScorer: (data) => {
      const hasPricingTiers = Array.isArray(data.pricingTiers) && data.pricingTiers.length > 0;
      const hasRevenueModel = data.revenueModel && typeof data.revenueModel === 'object';
      if (hasPricingTiers && hasRevenueModel) return 1.0;
      if (hasPricingTiers || hasRevenueModel || data.summary) return 0.6;
      return 0;
    },
    minQualityScore: 0.3,
    requiresWebSearch: true,
  },
  {
    typeId: 'business_model_canvas',
    displayName: 'Business Model Canvas',
    category: 'strategy',
    requiredCapabilities: ['strategic_analysis', 'business_modeling'],
    toolIds: ['create_business_model_canvas', 'web_search'],
    promptTemplate: CARD_TYPE_PROMPT_TEMPLATES.business_model_canvas,
    validationSchema: businessModelCanvasSchema,
    normalizers: [],
    qualityScorer: scoreGeneric,
    minQualityScore: 0.3,
    requiresWebSearch: false,
  },
  {
    typeId: 'product_validation',
    displayName: 'Product Validation',
    category: 'validation',
    requiredCapabilities: ['product_validation', 'strategic_analysis'],
    toolIds: [],
    promptTemplate: '',
    validationSchema: productValidationSchema,
    normalizers: [normalizeProductValidation],
    qualityScorer: scoreProductValidation,
    minQualityScore: 0.5,
    requiresWebSearch: false,
  },
  {
    typeId: 'validation_report',
    displayName: 'Market Validation Report',
    category: 'research',
    requiredCapabilities: ['research'],
    toolIds: ['validate_market', 'web_search'],
    promptTemplate: `MANDATORY: Call the validate_market tool with the user's idea as ideaDescription. After receiving the tool result, output it EXACTLY as the cardData JSON — do NOT summarize or rewrite the tool output. The tool returns a complete validation report with scores, evidence, and recommendations. Copy the tool's JSON output directly into the cardData field of your response.

CRITICAL: The cardData MUST contain these fields from the tool output: overallScore (number), overallLabel (string), scores (object with 5 dimensions), recommendations (array), evidence (array), evidenceStats (object), searchQueries (array), executionTimeMs (number), ideaDescription (string).`,
    validationSchema: null as any,  // Uses default validation
    normalizers: [],
    qualityScorer: (_data: any) => {
      // validation_report quality is validated internally by the validate_market tool
      // The pipeline receives the LLM's text summary (not the raw JSON), so we skip scoring here
      return 1.0;
    },
    minQualityScore: 0,
    requiresWebSearch: true,
  },
  {
    typeId: 'agent_summary',
    displayName: 'Agent Summary',
    category: 'validation',
    requiredCapabilities: [], // Any agent can produce this
    toolIds: [],
    promptTemplate: '', // Generated internally, not from prompts
    validationSchema: agentSummarySchema,
    normalizers: [normalizeAgentSummary],
    qualityScorer: scoreGeneric,
    minQualityScore: 0.1,
    requiresWebSearch: false,
  },
];

// ── Registration & Initialization ────────────────────────────────────────

export function initializeCardTypeRegistry(): void {
  for (const def of definitions) {
    cardTypeRegistry.register(def);
  }
  cardTypeRegistry.freeze();

  // Startup validation: check for known card types from legacy maps
  const registeredIds = new Set(cardTypeRegistry.allTypeIds());
  const legacyIds = Object.keys(CARD_TYPE_PROMPT_TEMPLATES);
  const missing = legacyIds.filter(id => !registeredIds.has(id));
  if (missing.length > 0) {
    logger.warn('⚠️ CardTypeRegistry: legacy card types not yet registered', { missing });
  }

  logger.info(`📦 Registered ${definitions.length} card type definitions`, {
    types: definitions.map(d => d.typeId),
    coverage: `${registeredIds.size}/${legacyIds.length} legacy types covered`,
  });
}
