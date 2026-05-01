import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';

// ── Types ──────────────────────────────────────────────────────────────────

export interface SpecificityScore {
  namedEntityCount: number;
  specificNumberCount: number;
  genericPhraseCount: number;
  overallScore: number;
  passed: boolean;
  failureReasons: string[];
}

export interface PersonaQualityReport {
  namePattern: 'alliterative' | 'template' | 'ok';
  evidenceGrounding: number;
  quoteQuality: 'marketing' | 'natural';
  passed: boolean;
  issues: string[];
}

export interface EvidenceGroundingScore {
  availableEvidence: number;
  referencedCount: number;
  score: number;
  threshold: number;
  passed: boolean;
}

// ── Constants ──────────────────────────────────────────────────────────────

const GENERIC_BLOCKLIST = [
  'focus on user acquisition',
  'build a waitlist',
  'leverage your network',
  'target underserved markets',
  'iterate based on feedback',
  'focus on differentiation',
  'build an mvp',
  'conduct user interviews',
  'optimize for growth',
  'establish product-market fit',
  'focus on retention',
  'scale your operations',
];

const MARKETING_BUZZWORDS = [
  'seamless', 'revolutionary', 'cutting-edge', 'game-changer',
  'robust', 'synergy', 'holistic', 'paradigm', 'disruptive',
  'best-in-class', 'world-class', 'next-generation',
];

const PERSONA_TEMPLATE_NAMES = [
  'alex the analyst', 'sam the startup founder', 'tech-savvy tom',
  'busy professional', 'early adopter', 'power user pete',
];

// Common words that look like named entities but aren't
const GENERIC_TERMS = new Set([
  'the product', 'our team', 'key features', 'the market', 'the user',
  'target audience', 'the platform', 'the solution', 'the app',
  'market research', 'competitive analysis', 'value proposition',
  'user experience', 'product manager', 'engineering manager',
]);

// Text-heavy card types that need strict specificity
const TEXT_HEAVY_TYPES = new Set([
  'strategy_insight', 'market_data', 'competitor_landscape',
  'monetization_analysis', 'pricing_strategy', 'gtm_strategy',
]);

// Visual card types with relaxed criteria
const VISUAL_TYPES = new Set([
  'wireframe', 'flowchart', 'erd_diagram', 'architecture_diagram',
]);

// ── Validator ──────────────────────────────────────────────────────────────

export class ContentSpecificityValidator {

  /**
   * Extract all text from a deliverable's cardData for validation.
   */
  static extractDeliverableText(cardData: any, cardType: string): string {
    if (!cardData) return '';
    try {
      switch (cardType) {
        case 'strategy_insight':
          return [
            cardData.summary,
            ...(Array.isArray(cardData.points) ? cardData.points.map((p: any) => `${p.title} ${p.text ?? p.description ?? ''}`) : []),
          ].filter(Boolean).join(' ');

        case 'persona_profile':
          return (Array.isArray(cardData.personas) ? cardData.personas : [])
            .map((p: any) => [p.name, p.bio, p.role, p.topGoal, p.topPain, p.quote,
              ...(Array.isArray(p.painPoints) ? p.painPoints : []),
              ...(Array.isArray(p.goals) ? p.goals : []),
            ].filter(Boolean).join(' ')).join(' ');

        case 'market_data':
          return [
            cardData.summary,
            ...(Array.isArray(cardData.metrics) ? cardData.metrics.map((m: any) => `${m.label} ${m.value} ${m.subtext ?? ''}`) : []),
            ...(Array.isArray(cardData.segments) ? cardData.segments.map((s: any) => `${s.name} ${s.size ?? ''} ${s.description ?? ''}`) : []),
          ].filter(Boolean).join(' ');

        case 'monetization_analysis':
          return [
            cardData.revenueModel,
            ...(Array.isArray(cardData.pricingTiers) ? cardData.pricingTiers.map((t: any) => `${t.name} ${t.price} ${(t.features ?? []).join(' ')}`) : []),
            cardData.competitorMonetization,
          ].filter(Boolean).join(' ');

        case 'competitor_landscape':
          return [
            cardData.summary,
            ...(Array.isArray(cardData.competitors) ? cardData.competitors.map((c: any) => `${c.name ?? c.company} ${c.description ?? ''} ${c.pricing ?? ''}`) : []),
          ].filter(Boolean).join(' ');

        default:
          return typeof cardData === 'string' ? cardData : JSON.stringify(cardData).slice(0, 5000);
      }
    } catch {
      return JSON.stringify(cardData).slice(0, 5000);
    }
  }

  /**
   * Gate 1: Check deliverable for named entities, specific numbers, and generic phrases.
   */
  static checkSpecificity(text: string, cardType: string): SpecificityScore {
    const failureReasons: string[] = [];

    // Skip visual types — they're checked differently
    if (VISUAL_TYPES.has(cardType)) {
      return { namedEntityCount: 0, specificNumberCount: 0, genericPhraseCount: 0, overallScore: 1.0, passed: true, failureReasons: [] };
    }

    // Named entities: capitalized multi-word phrases not in generic terms
    const entityMatches = text.match(/[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+/g) ?? [];
    const namedEntityCount = entityMatches.filter(e => !GENERIC_TERMS.has(e.toLowerCase())).length;

    // Specific numbers: $X, X%, X,XXX, XKMB, year-like numbers
    const numberMatches = text.match(/\$[\d,.]+[KMB]?|\d+\.?\d*%|\d{1,3}(?:,\d{3})+|\d+[KMB]\b/gi) ?? [];
    const specificNumberCount = numberMatches.length;

    // Generic phrases: blocklist substring match
    const textLower = text.toLowerCase();
    const genericPhraseCount = GENERIC_BLOCKLIST.filter(phrase => textLower.includes(phrase)).length;

    // Score
    let overallScore = 0;
    if (namedEntityCount >= 1) overallScore += 0.4;
    if (specificNumberCount >= 2) overallScore += 0.4;
    if (genericPhraseCount === 0) overallScore += 0.2;

    // Pass criteria varies by card type
    const threshold = TEXT_HEAVY_TYPES.has(cardType) ? 0.6 : 0.4;
    const passed = overallScore >= threshold;

    if (namedEntityCount < 1) failureReasons.push('No named entities (competitor names, product names) found');
    if (specificNumberCount < 2) failureReasons.push('Fewer than 2 specific numbers (prices, percentages, market sizes)');
    if (genericPhraseCount > 0) {
      const found = GENERIC_BLOCKLIST.filter(p => textLower.includes(p));
      failureReasons.push(`Generic phrases detected: "${found.join('", "')}"`);
    }

    return { namedEntityCount, specificNumberCount, genericPhraseCount, overallScore, passed, failureReasons };
  }

  /**
   * Gate 2: Persona-specific quality checks.
   */
  static checkPersonaQuality(cardData: any, evidenceNames: string[]): PersonaQualityReport {
    const issues: string[] = [];
    let namePattern: PersonaQualityReport['namePattern'] = 'ok';
    let evidenceGrounding = 0;
    let quoteQuality: PersonaQualityReport['quoteQuality'] = 'natural';

    const personas = Array.isArray(cardData.personas) ? cardData.personas : [];
    if (personas.length === 0) {
      return { namePattern: 'ok', evidenceGrounding: 0, quoteQuality: 'natural', passed: true, issues: [] };
    }

    for (const persona of personas) {
      const name = (persona.name ?? '').toString();
      const role = (persona.role ?? '').toString();
      const firstName = name.split(' ')[0] ?? '';
      const roleWords = role.split(/\s+/).filter((w: string) => w.length > 3);

      // Alliterative check: first letter of name matches first letter of role keyword
      if (firstName.length > 0 && roleWords.length > 0) {
        const nameInitial = firstName[0].toLowerCase();
        const hasAlliteration = roleWords.some((w: string) => w[0]?.toLowerCase() === nameInitial);
        if (hasAlliteration) {
          namePattern = 'alliterative';
          issues.push(`Alliterative name detected: "${name}" matches role "${role}"`);
        }
      }

      // Template name check
      const nameLower = name.toLowerCase();
      if (PERSONA_TEMPLATE_NAMES.some(t => nameLower.includes(t))) {
        namePattern = 'template';
        issues.push(`Template persona name detected: "${name}"`);
      }

      // Evidence grounding: check if pain points mention any evidence names
      const painText = [
        ...(Array.isArray(persona.painPoints) ? persona.painPoints : []),
        persona.topPain ?? '',
      ].join(' ').toLowerCase();
      const refs = evidenceNames.filter(n => painText.includes(n.toLowerCase()));
      evidenceGrounding += refs.length;

      // Quote quality: check for marketing buzzwords
      const quote = (persona.quote ?? '').toLowerCase();
      if (quote && MARKETING_BUZZWORDS.some(bw => quote.includes(bw))) {
        quoteQuality = 'marketing';
        issues.push(`Marketing buzzword in persona quote: "${persona.quote?.slice(0, 50)}..."`);
      }
    }

    const hasEvidence = evidenceNames.length > 0;
    const passed = namePattern === 'ok'
      && (!hasEvidence || evidenceGrounding >= 1)
      && quoteQuality === 'natural';

    if (hasEvidence && evidenceGrounding === 0) {
      issues.push('No evidence references in persona pain points (competitors/tools from validation not mentioned)');
    }

    return { namePattern, evidenceGrounding, quoteQuality, passed, issues };
  }

  /**
   * Gate 3: Count evidence references in deliverable text.
   */
  static checkEvidenceGrounding(text: string, evidenceIndex: Set<string>, cardType: string): EvidenceGroundingScore {
    const availableEvidence = evidenceIndex.size;
    if (availableEvidence === 0) {
      return { availableEvidence: 0, referencedCount: 0, score: 0, threshold: 0, passed: true };
    }

    const textLower = text.toLowerCase();
    let referencedCount = 0;
    for (const item of evidenceIndex) {
      if (item.length >= 3 && textLower.includes(item.toLowerCase())) {
        referencedCount++;
      }
    }

    // Threshold per card type
    let threshold = 0;
    if (TEXT_HEAVY_TYPES.has(cardType)) threshold = 2;
    else if (cardType === 'persona_profile') threshold = 1;
    // Visual types: threshold = 0

    const passed = referencedCount >= threshold;

    return { availableEvidence, referencedCount, score: referencedCount, threshold, passed };
  }

  /**
   * Build evidence index (competitor names, URLs, key terms) from session.
   */
  static async buildEvidenceIndex(sessionId: string): Promise<Set<string>> {
    const index = new Set<string>();
    try {
      const { EvidenceItem } = await import('../models/EvidenceItem');
      const { ValidationReport } = await import('../models/ValidationReport');

      const reportRepo = AppDataSource.getRepository(ValidationReport);
      const report = await reportRepo.findOne({ where: { projectId: sessionId }, relations: ['evidenceItems'] });
      if (!report || !report.evidenceItems) return index;

      for (const item of report.evidenceItems) {
        // Competitor names from title
        if (item.evidenceType === 'competitor' && item.sourceTitle) {
          // Extract first meaningful part of title (before ":", "|", "-")
          const name = item.sourceTitle.split(/[:|–\-]/)[0].trim();
          if (name.length >= 3 && name.length <= 50) index.add(name);
        }
        // Source URLs (shortened)
        if (item.sourceUrl) {
          try {
            const hostname = new URL(item.sourceUrl).hostname.replace('www.', '');
            index.add(hostname);
          } catch { /* invalid URL */ }
        }
      }

      logger.info('Evidence index built', { sessionId, indexSize: index.size });
    } catch (error) {
      logger.warn('Failed to build evidence index', {
        sessionId, error: error instanceof Error ? error.message : String(error),
      });
    }
    return index;
  }
}
