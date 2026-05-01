/**
 * ValidationScoringService — Evidence classification and market validation scoring
 *
 * Takes raw search results → classifies evidence → computes 5-dimension scores
 * → generates opinionated recommendations via LLM.
 *
 * Branch: 052-market-validation-engine
 */

import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { logger } from '../config/logger';
import { RawSearchResult } from './MarketSearchService';
import {
  EvidenceSourceCategory,
  EvidenceSentiment,
  EvidenceType,
} from '../models/EvidenceItem';
import {
  ValidationScores,
  ValidationDimensionScore,
  ValidationLabel,
  ValidationRecommendation,
} from '../models/ValidationReport';

export interface ClassifiedEvidence {
  sourceCategory: EvidenceSourceCategory;
  sourceUrl: string;
  sourceTitle: string;
  snippet: string;
  publishedAt: Date | null;
  sentiment: EvidenceSentiment;
  relevanceScore: number;
  evidenceType: EvidenceType;
  metadata: Record<string, any> | null;
}

function scoreToLabel(score: number): ValidationLabel {
  if (score <= 3) return 'Weak';
  if (score <= 5) return 'Moderate';
  if (score <= 7) return 'Promising';
  return 'Strong';
}

// Competition uses inverted scoring (low = crowded market, high = open market).
// Use distinct labels so "Competition: 1 — Saturated" is never misread as "no competition".
function competitionLabel(score: number): ValidationLabel {
  if (score <= 2) return 'Saturated';
  if (score <= 4) return 'Crowded';
  if (score <= 6) return 'Moderate';
  if (score <= 8) return 'Open';
  return 'Blue Ocean';
}

export class ValidationScoringService {
  /**
   * Classify raw search results into structured evidence items.
   * Uses LLM to determine sentiment, evidence type, and relevance.
   */
  static async classifyEvidence(
    results: RawSearchResult[],
    ideaDescription: string,
    workspaceId?: string,
  ): Promise<ClassifiedEvidence[]> {
    const allResults: Array<{ sourceCategory: EvidenceSourceCategory; url: string; title: string; snippet: string; date?: string }> = [];

    for (const result of results) {
      for (const r of result.results) {
        allResults.push({
          sourceCategory: result.sourceCategory,
          url: r.url,
          title: r.title,
          snippet: r.snippet,
          date: r.date,
        });
      }
    }

    if (allResults.length === 0) return [];

    // Batch classify in chunks of 15 to stay within token limits
    const classified: ClassifiedEvidence[] = [];
    const chunkSize = 15;

    for (let i = 0; i < allResults.length; i += chunkSize) {
      const chunk = allResults.slice(i, i + chunkSize);
      const chunkClassified = await this.classifyChunk(chunk, ideaDescription, workspaceId);
      classified.push(...chunkClassified);
    }

    // URL validation and cleanup
    const validItems: ClassifiedEvidence[] = [];
    for (const item of classified) {
      // Validate URL
      try {
        const url = new URL(item.sourceUrl);
        // Strip tracking parameters
        const trackingParams = [
          'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
          'fbclid', 'gclid', 'dclid', 'msclkid', 'mc_cid', 'mc_eid',
          'ref', '_ga', '_gl', 'yclid', 'twclid',
        ];
        for (const param of trackingParams) {
          url.searchParams.delete(param);
        }
        item.sourceUrl = url.toString();
        validItems.push(item);
      } catch {
        logger.debug('Skipping evidence item with invalid URL', { url: item.sourceUrl });
        // Skip items with invalid URLs
      }
    }

    // Try to extract better dates from snippets for items missing publishedAt
    for (const item of validItems) {
      if (!item.publishedAt && item.snippet) {
        item.publishedAt = this.extractDateFromSnippet(item.snippet);
      }
    }

    // Deduplicate by URL (keep highest relevance)
    const byUrl = new Map<string, ClassifiedEvidence>();
    for (const item of validItems) {
      const existing = byUrl.get(item.sourceUrl);
      if (!existing || item.relevanceScore > existing.relevanceScore) {
        byUrl.set(item.sourceUrl, item);
      }
    }

    return Array.from(byUrl.values());
  }

  private static async classifyChunk(
    chunk: Array<{ sourceCategory: EvidenceSourceCategory; url: string; title: string; snippet: string; date?: string }>,
    ideaDescription: string,
    workspaceId?: string,
  ): Promise<ClassifiedEvidence[]> {
    const itemsJson = chunk.map((item, idx) => ({
      idx,
      title: item.title.substring(0, 200),
      snippet: item.snippet.substring(0, 300),
      source: item.sourceCategory,
    }));

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'Evidence Classification',
        taskDescription: 'Classify search results for market validation',
        workspaceId,
        systemPrompt: `You are a market research analyst. Classify each search result for relevance to a startup idea.
For each item, return: sentiment (positive/negative/neutral/mixed), evidenceType (complaint/review/discussion/competitor/pricing/funding/launch/trend), relevanceScore (0.0-1.0).
Return JSON array only.`,
        userPrompt: `Startup idea: "${ideaDescription}"

Classify these search results:
${JSON.stringify(itemsJson, null, 2)}

Return a JSON array where each element has: { "idx": number, "sentiment": string, "evidenceType": string, "relevanceScore": number }
Ensure all string values in function call arguments are properly JSON-escaped.`,
        jsonMode: true,
        priority: 'speed',
        forceModel: 'gemini-flash',
        temperature: 0.1,
        maxTokens: 2000,
      });

      let classifications: Array<{ idx: number; sentiment: string; evidenceType: string; relevanceScore: number }> = [];

      try {
        const parsed = JSON.parse(response.content);
        classifications = Array.isArray(parsed) ? parsed : (parsed.items || parsed.results || []);
      } catch {
        logger.warn('⚠️ Failed to parse classification response, using defaults');
      }

      return chunk.map((item, idx) => {
        const classification = classifications.find((c) => c.idx === idx);
        return {
          sourceCategory: item.sourceCategory,
          sourceUrl: item.url,
          sourceTitle: item.title,
          snippet: item.snippet,
          publishedAt: item.date ? this.parseDate(item.date) : null,
          sentiment: (classification?.sentiment as EvidenceSentiment) || 'neutral',
          relevanceScore: classification?.relevanceScore ?? 0.5,
          evidenceType: (classification?.evidenceType as EvidenceType) || 'discussion',
          metadata: null,
        };
      });
    } catch (error) {
      logger.warn('⚠️ Evidence classification failed, using defaults', {
        error: error instanceof Error ? error.message : 'Unknown',
      });

      return chunk.map((item) => ({
        sourceCategory: item.sourceCategory,
        sourceUrl: item.url,
        sourceTitle: item.title,
        snippet: item.snippet,
        publishedAt: item.date ? this.parseDate(item.date) : null,
        sentiment: 'neutral' as EvidenceSentiment,
        relevanceScore: 0.5,
        evidenceType: 'discussion' as EvidenceType,
        metadata: null,
      }));
    }
  }

  /**
   * Calculate recency weight for an evidence item based on publishedAt date.
   * Last 3 months = 1.5x, 3-12 months = 1.0x, older = 0.5x, no date = 0.7x.
   */
  private static recencyWeight(item: ClassifiedEvidence): number {
    if (!item.publishedAt) return 0.7;
    const now = new Date();
    const ageMs = now.getTime() - new Date(item.publishedAt).getTime();
    const ageMonths = ageMs / (1000 * 60 * 60 * 24 * 30);
    if (ageMonths <= 3) return 1.5;
    if (ageMonths <= 12) return 1.0;
    return 0.5;
  }

  /**
   * Extract pricing figures from evidence snippets.
   * Matches patterns like $29, $99/mo, $199/month, $X,XXX.
   */
  private static extractPricing(evidenceItems: ClassifiedEvidence[]): string[] {
    const pricePatterns = [
      /\$[\d,]+(?:\.\d{2})?(?:\s*\/\s*(?:mo|month|yr|year|user|seat))?/gi,
      /\d+\s*\/\s*(?:mo|month)/gi,
    ];
    const prices = new Set<string>();
    for (const item of evidenceItems) {
      const text = `${item.sourceTitle} ${item.snippet}`;
      for (const pattern of pricePatterns) {
        const matches = text.match(pattern);
        if (matches) {
          matches.forEach((m) => prices.add(m.trim()));
        }
      }
    }
    return Array.from(prices);
  }

  /**
   * Compute validation scores from classified evidence.
   * Rule-based weighted scoring with recency weighting, funding awareness,
   * pricing extraction, and evidence-linked justifications.
   */
  static computeScores(evidence: ClassifiedEvidence[], ideaDescription: string): ValidationScores {
    const complaints = evidence.filter((e) => e.evidenceType === 'complaint');
    const discussions = evidence.filter((e) => e.evidenceType === 'discussion');
    const reviews = evidence.filter((e) => e.evidenceType === 'review');
    const competitors = evidence.filter((e) => e.evidenceType === 'competitor');
    const pricing = evidence.filter((e) => e.evidenceType === 'pricing');
    const funding = evidence.filter((e) => e.evidenceType === 'funding');
    const launches = evidence.filter((e) => e.evidenceType === 'launch');
    const trends = evidence.filter((e) => e.evidenceType === 'trend');

    // --- Demand Strength (25% weight) ---
    // Apply recency weighting: recent evidence counts more
    const demandItems = [...complaints, ...discussions, ...reviews];
    const weightedDemandSignals = demandItems.reduce((sum, item) => sum + this.recencyWeight(item), 0);
    const negativeComplaints = complaints.filter((e) => e.sentiment === 'negative');
    const weightedNegative = negativeComplaints.reduce((sum, item) => sum + this.recencyWeight(item), 0);
    let demandScore = Math.min(10, weightedDemandSignals * 0.8 + weightedNegative * 0.5);
    const recentDemandCount = demandItems.filter((e) => this.recencyWeight(e) === 1.5).length;

    // --- Competition Density (20% weight) - inverted ---
    // Continuous function: 0 competitors = 10, 1 = 7.5, 3 = 5, 7 = 2.5, 15+ = 1
    const competitorCount = competitors.length;
    let competitionScore = Math.max(1, 10 - Math.log2(competitorCount + 1) * 2.5);

    // Low-confidence penalty: if evidence comes from fewer than 3 unique source categories,
    // competition data is unreliable — penalize the score toward "uncertain" (5-6 range)
    const uniqueSourceCategories = new Set(evidence.map(e => e.sourceCategory));
    if (uniqueSourceCategories.size < 3 && competitorCount <= 2) {
      // Insufficient source diversity — don't claim Blue Ocean, pull toward moderate
      competitionScore = Math.min(competitionScore, 6);
      logger.info('Competition score capped due to low source diversity', {
        uniqueSources: uniqueSourceCategories.size,
        competitorCount,
        cappedScore: competitionScore,
      });
    }

    // Funding awareness: funded incumbents make the market harder
    const allCompetitorText = [...competitors, ...funding].map((e) => `${e.sourceTitle} ${e.snippet}`.toLowerCase());
    const fundingDetectionPattern = /series\s*[b-z]|\$\d+\s*(?:m|million|billion)/i;
    const hasFundedIncumbents = allCompetitorText.some((t) => fundingDetectionPattern.test(t));
    if (hasFundedIncumbents) {
      competitionScore = Math.max(1, competitionScore - 1);
    }

    // G2/review rating awareness: high ratings = entrenched competitors
    const highRatingPattern = /(?:4\.[5-9]|5\.0)\s*(?:\/\s*5|out\s*of\s*5|stars?|rating)/i;
    const hasHighRatedCompetitors = allCompetitorText.some((t) => highRatingPattern.test(t));
    if (hasHighRatedCompetitors) {
      competitionScore = Math.max(1, competitionScore - 1);
    }

    // --- Willingness to Pay (25% weight) ---
    const hasPricingEvidence = pricing.length > 0;
    const positiveReviews = reviews.filter((e) => e.sentiment === 'positive').length;
    const extractedPrices = this.extractPricing([...pricing, ...competitors, ...reviews]);
    let wtpScore = 0;
    if (hasPricingEvidence) wtpScore += 4;
    if (positiveReviews > 0) wtpScore += Math.min(2, positiveReviews * 0.5);
    if (competitorCount > 0) wtpScore += 1;
    if (extractedPrices.length > 0) wtpScore += Math.min(2, extractedPrices.length * 0.5);
    // Multiple price points = strong WTP signal
    if (extractedPrices.length >= 3) wtpScore += 2;
    // Multiple pricing tiers identified
    if (pricing.length >= 2) wtpScore += 1.5;
    wtpScore = Math.min(10, wtpScore);

    // --- Market Timing (15% weight) ---
    // Weight recent launches (< 6 months) more heavily than older ones
    const sixMonthsMs = 6 * 30 * 24 * 60 * 60 * 1000;
    const recentLaunchCount = launches.filter((l) => {
      if (!l.publishedAt) return false;
      return (Date.now() - new Date(l.publishedAt).getTime()) < sixMonthsMs;
    }).length;
    const olderLaunchCount = launches.length - recentLaunchCount;
    const recentFundingCount = funding.filter((f) => this.recencyWeight(f) >= 1.0).length;
    let timingScore = 4;
    timingScore += Math.min(3, recentLaunchCount * 1.5 + olderLaunchCount * 0.5);
    timingScore += Math.min(2, recentFundingCount);
    if (trends.length > 0) timingScore += 1;
    timingScore = Math.min(10, timingScore);

    // --- Accessibility (10% weight) ---
    let accessScore = 5;
    if (hasFundedIncumbents) accessScore -= 3;
    if (hasHighRatedCompetitors) accessScore -= 2;
    // Network effects penalty: markets with strong network effects are harder to enter
    const networkEffectPatterns = /network\s*effect|viral|winner.take|lock.in|switching\s*cost/i;
    const hasNetworkEffects = allCompetitorText.some((t) => networkEffectPatterns.test(t));
    if (hasNetworkEffects) accessScore -= 2;
    if (competitorCount > 5) accessScore -= 1;
    accessScore = Math.max(1, Math.min(10, accessScore));

    // Round scores to 1 decimal
    demandScore = Math.round(demandScore * 10) / 10;
    competitionScore = Math.round(competitionScore * 10) / 10;
    wtpScore = Math.round(wtpScore * 10) / 10;
    timingScore = Math.round(timingScore * 10) / 10;
    accessScore = Math.round(accessScore * 10) / 10;

    // Build justification strings with actual numbers and evidence references
    const demandJustification = [
      `${demandItems.length} demand signals found (${complaints.length} complaints, ${discussions.length} discussions, ${reviews.length} reviews).`,
      recentDemandCount > 0 ? `${recentDemandCount} from the last 3 months (weighted 1.5x).` : null,
      negativeComplaints.length > 0 ? `${negativeComplaints.length} users expressed specific pain points.` : 'Limited complaint signals.',
    ].filter(Boolean).join(' ');

    const competitionJustification = (() => {
      if (competitorCount === 0) {
        return 'No direct competitors found — potential greenfield opportunity or undiscovered market.';
      }
      const parts = [`${competitorCount} direct competitors identified.`];
      if (hasFundedIncumbents) parts.push('Funded incumbents detected (Series B+ or $M+ raised) — score reduced.');
      if (hasHighRatedCompetitors) parts.push('Competitors with high review ratings (4.5+/5) — entrenched players present.');
      parts.push(competitorCount > 5 ? 'Crowded market — differentiation is critical.' : 'Moderate competition with room for new entrants.');
      return parts.join(' ');
    })();

    const wtpJustification = (() => {
      const parts: string[] = [];
      if (hasPricingEvidence) {
        parts.push(`${pricing.length} pricing evidence items found from competitors.`);
      }
      if (extractedPrices.length > 0) {
        parts.push(`Detected price points: ${extractedPrices.slice(0, 5).join(', ')}.`);
      }
      if (positiveReviews > 0) {
        parts.push(`${positiveReviews} positive reviews suggest satisfaction with existing paid solutions.`);
      }
      if (parts.length === 0) {
        parts.push('Limited pricing data available. Market willingness to pay is uncertain.');
      }
      return parts.join(' ');
    })();

    const timingJustification = [
      recentLaunchCount > 0 ? `${recentLaunchCount} product launches in the last 6 months (weighted heavily).` : null,
      olderLaunchCount > 0 ? `${olderLaunchCount} older launches.` : null,
      recentLaunchCount === 0 && olderLaunchCount === 0 ? 'No product launches detected.' : null,
      recentFundingCount > 0 ? `${recentFundingCount} recent funding rounds detected.` : `${funding.length} funding signals found.`,
      (recentLaunchCount + recentFundingCount) > 2 ? 'Active market with growing interest.' : 'Stable market without major recent activity.',
    ].filter(Boolean).join(' ');

    const accessJustification = accessScore >= 7
      ? 'Low barriers to entry. Market is accessible for new startups.'
      : `Moderate barriers — ${[
          hasFundedIncumbents ? 'funded incumbents' : '',
          hasHighRatedCompetitors ? 'high-rated competitors' : '',
          competitorCount > 5 ? 'competitive density' : '',
        ].filter(Boolean).join(' and ')} increase entry difficulty.`;

    return {
      demandStrength: {
        score: demandScore,
        label: scoreToLabel(demandScore),
        justification: demandJustification,
        evidenceIds: [], // Filled by caller after persisting evidence
      },
      competitionDensity: {
        score: competitionScore,
        label: competitionLabel(competitionScore),
        justification: competitionJustification,
        evidenceIds: [],
      },
      willingnessToPay: {
        score: wtpScore,
        label: scoreToLabel(wtpScore),
        justification: wtpJustification,
        evidenceIds: [],
      },
      marketTiming: {
        score: timingScore,
        label: scoreToLabel(timingScore),
        justification: timingJustification,
        evidenceIds: [],
      },
      accessibility: {
        score: accessScore,
        label: scoreToLabel(accessScore),
        justification: accessJustification,
        evidenceIds: [],
      },
    };
  }

  /**
   * Compute overall score as weighted average.
   * Applies confidence penalty when evidence is sparse and clamps to 0.5-9.5.
   *
   * @param scores - The 5-dimension validation scores
   * @param evidenceCount - Total evidence items used for scoring (optional, for confidence penalty)
   */
  static computeOverallScore(scores: ValidationScores, evidenceCount?: number): { score: number; label: ValidationLabel } {
    let weighted =
      scores.demandStrength.score * 0.35 +
      scores.competitionDensity.score * 0.20 +
      scores.willingnessToPay.score * 0.20 +
      scores.marketTiming.score * 0.15 +
      scores.accessibility.score * 0.10;

    // T010: Confidence penalty — insufficient evidence should not produce high scores
    if (evidenceCount !== undefined) {
      if (evidenceCount < 5) {
        weighted *= 0.6;
        logger.info('Confidence penalty applied: evidence < 5', { evidenceCount, penalty: 0.6 });
      } else if (evidenceCount < 10) {
        weighted *= 0.8;
        logger.info('Confidence penalty applied: evidence < 10', { evidenceCount, penalty: 0.8 });
      }
    }

    // T011: Clamp to 0.5-9.5 to avoid mathematically impossible extremes
    const clamped = Math.max(0.5, Math.min(9.5, weighted));
    const score = Math.round(clamped * 10) / 10;
    return { score, label: scoreToLabel(score) };
  }

  /**
   * Generate opinionated recommendations based on scores and evidence.
   * Uses LLM for nuanced, evidence-linked recommendations.
   */
  static async generateRecommendations(
    scores: ValidationScores,
    evidence: ClassifiedEvidence[],
    ideaDescription: string,
    workspaceId?: string,
  ): Promise<ValidationRecommendation[]> {
    const overall = this.computeOverallScore(scores);

    // --- Rule-based pattern detection (prepend/append to LLM recommendations) ---
    const ruleBasedRecs: ValidationRecommendation[] = [];

    // If overall score is very low, prepend a pivot recommendation
    if (overall.score < 4) {
      ruleBasedRecs.push({
        type: 'pivot',
        title: 'Pivot to a stronger angle',
        body: `Score ${overall.score}/10 — weak market signals. Narrow the audience or explore adjacent problems with stronger demand.`,
        evidenceIds: [],
        priority: 'high',
      });
    }

    // High demand + saturated market (low openness score) = niche focus needed
    if (scores.demandStrength.score >= 7 && scores.competitionDensity.score <= 3) {
      ruleBasedRecs.push({
        type: 'warning',
        title: 'Pick a niche — market is crowded',
        body: `Demand ${scores.demandStrength.score}/10 but market openness only ${scores.competitionDensity.score}/10 (${scores.competitionDensity.label}). Target a specific vertical incumbents ignore.`,
        evidenceIds: [],
        priority: 'high',
      });
    }

    // High WTP = premium pricing opportunity
    if (scores.willingnessToPay.score >= 8) {
      ruleBasedRecs.push({
        type: 'opportunity',
        title: 'Price premium — market will pay',
        body: `WTP scored ${scores.willingnessToPay.score}/10. Competitors charge real money. Price on value, not cost.`,
        evidenceIds: [],
        priority: 'medium',
      });
    }

    // Build evidence summary for LLM
    const evidenceSummary = evidence
      .filter((e) => e.relevanceScore >= 0.5)
      .slice(0, 20)
      .map((e) => `[${e.sourceCategory}] ${e.sourceTitle}: "${e.snippet.substring(0, 150)}" (${e.sentiment}, ${e.evidenceType})`)
      .join('\n');

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'Market Validation Recommendations',
        taskDescription: 'Generate opinionated market validation recommendations',
        workspaceId,
        systemPrompt: `You are a brutally honest startup advisor. Generate 3-4 short, actionable recommendations.

STYLE RULES (CRITICAL):
- Title: sentence case (NOT Title Case), max 6 words. Example: "Focus on a specific niche" NOT "Focus On A Specific Niche"
- Body: 1-2 sentences max (under 40 words). Be direct. Reference a specific competitor or number.
- No filler words. No "consider", "it's important to". Just state what to do.

Be OPINIONATED:
- If score < 4: Recommend pivoting
- If competition > 7: Warn and suggest niches
- If demand > 7: Highlight the opportunity
- Always include one concrete next step

Return JSON array only.`,
        userPrompt: `Idea: "${ideaDescription}"

Score: ${overall.score}/10.
Demand Strength: ${scores.demandStrength.score}/10 (${scores.demandStrength.label}).
Market Openness: ${scores.competitionDensity.score}/10 (${scores.competitionDensity.label}) — NOTE: HIGH score = OPEN market (few competitors), LOW score = SATURATED market (many competitors). This is an INVERTED scale.
Willingness to Pay: ${scores.willingnessToPay.score}/10 (${scores.willingnessToPay.label}).
Market Timing: ${scores.marketTiming.score}/10 (${scores.marketTiming.label}).

Evidence: ${evidenceSummary}

Return JSON array: { "type": "opportunity"|"warning"|"pivot"|"next_step", "title": string (sentence case, max 6 words), "body": string (1-2 sentences, under 40 words), "priority": "high"|"medium"|"low" }
Ensure all string values are properly JSON-escaped.`,
        jsonMode: true,
        priority: 'quality',
        forceModel: 'gemini-flash',
        temperature: 0.4,
        maxTokens: 3000,
      });

      let llmRecommendations: ValidationRecommendation[] = [];
      try {
        const parsed = JSON.parse(response.content);
        const items = Array.isArray(parsed) ? parsed : (parsed.recommendations || parsed.items || []);
        llmRecommendations = items.map((r: any) => ({
          type: r.type || 'next_step',
          title: r.title || 'Recommendation',
          body: r.body || r.description || '',
          evidenceIds: [], // Linked by caller
          priority: r.priority || 'medium',
        }));
      } catch {
        logger.warn('Failed to parse recommendations, generating defaults');
      }

      // Filter out LLM recommendations with empty or placeholder body text
      llmRecommendations = llmRecommendations.filter((rec) => {
        const body = (rec.body || '').trim().toLowerCase();
        return body.length > 0 && body !== 'n/a' && body !== 'none' && body !== 'null' && body !== '-';
      });

      // Merge: rule-based recs first, then LLM recs
      const recommendations = [...ruleBasedRecs, ...llmRecommendations];

      // Sort by priority: high > medium > low
      const priorityOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };
      recommendations.sort((a, b) => (priorityOrder[a.priority] ?? 1) - (priorityOrder[b.priority] ?? 1));

      // Ensure at least one recommendation
      if (recommendations.length === 0) {
        recommendations.push({
          type: overall.score >= 6 ? 'next_step' : 'warning',
          title: overall.score >= 6 ? 'Proceed with MVP validation' : 'Reconsider approach',
          body: overall.score >= 6
            ? 'Evidence suggests market demand exists. Build a minimal prototype and test with target users.'
            : 'Limited market signals found. Consider validating the problem more deeply before building.',
          evidenceIds: [],
          priority: 'high',
        });
      }

      return recommendations;
    } catch (error) {
      logger.warn('Recommendation generation failed', {
        error: error instanceof Error ? error.message : 'Unknown',
      });

      // Still return rule-based recs if LLM fails
      if (ruleBasedRecs.length > 0) {
        ruleBasedRecs.push({
          type: 'next_step',
          title: 'Manual validation recommended',
          body: 'LLM-based recommendation generation encountered an issue. The above recommendations are pattern-based. Review the evidence and scores for deeper analysis.',
          evidenceIds: [],
          priority: 'medium',
        });
        return ruleBasedRecs;
      }

      return [{
        type: 'next_step',
        title: 'Manual validation recommended',
        body: 'Automated recommendation generation encountered an issue. Review the evidence and scores above to form your own assessment.',
        evidenceIds: [],
        priority: 'high',
      }];
    }
  }

  /**
   * Generate follow-up suggestions after validation, based on scores and evidence.
   * Each suggestion includes top evidence items of the relevant type and an actionPrompt
   * the user can send to start a new session.
   */
  static generateFollowUpSuggestions(
    report: { overallScore: number | null; scores: ValidationScores | null; evidenceStats: any },
    evidence: Array<{ sourceCategory: string; snippet: string; sourceUrl: string; evidenceType: string; relevanceScore: number }>,
  ): Array<{
    type: string;
    title: string;
    description: string;
    evidenceCount: number;
    topEvidence: Array<{ sourceCategory: string; snippet: string; sourceUrl: string }>;
    actionPrompt: string;
  }> {
    const suggestions: Array<{
      type: string;
      title: string;
      description: string;
      evidenceCount: number;
      topEvidence: Array<{ sourceCategory: string; snippet: string; sourceUrl: string }>;
      actionPrompt: string;
    }> = [];

    const scores = report.scores;
    if (!scores) return suggestions;

    // Helper: pick top 2 evidence items by relevance for a given type filter
    const topEvidenceByType = (types: string[]): Array<{ sourceCategory: string; snippet: string; sourceUrl: string }> =>
      evidence
        .filter((e) => types.includes(e.evidenceType))
        .sort((a, b) => b.relevanceScore - a.relevanceScore)
        .slice(0, 2)
        .map((e) => ({ sourceCategory: e.sourceCategory, snippet: e.snippet, sourceUrl: e.sourceUrl }));

    // 1. Strong demand → persona suggestion
    const complaintsCount = evidence.filter((e) => e.evidenceType === 'complaint' || e.evidenceType === 'discussion').length;
    if (scores.demandStrength.score >= 7) {
      suggestions.push({
        type: 'persona',
        title: `Build personas from ${complaintsCount} real complaints`,
        description: `Your demand score is ${scores.demandStrength.score}/10. Use the real complaints and discussions found during validation to create evidence-based user personas.`,
        evidenceCount: complaintsCount,
        topEvidence: topEvidenceByType(['complaint', 'discussion']),
        actionPrompt: 'Create user personas based on the real complaints found in my market validation [NARROW:persona_profile]',
      });
    }

    // 2. High competition → competitor deep-dive
    const competitorCount = evidence.filter((e) => e.evidenceType === 'competitor').length;
    if (scores.competitionDensity.score <= 6 && competitorCount > 0) {
      suggestions.push({
        type: 'competitor_analysis',
        title: `Analyze ${competitorCount} competitors' weaknesses`,
        description: `Competition density is ${scores.competitionDensity.score}/10. Dig deeper into competitor weaknesses to find your differentiation angle.`,
        evidenceCount: competitorCount,
        topEvidence: topEvidenceByType(['competitor', 'review']),
        actionPrompt: 'Analyze the weaknesses of competitors found in my market validation and identify differentiation opportunities [NARROW:competitor_landscape]',
      });
    }

    // 3. Strong WTP → pricing strategy
    if (scores.willingnessToPay.score >= 7) {
      const pricingItems = evidence.filter((e) => e.evidenceType === 'pricing');
      // Extract price range from evidence snippets
      const pricePattern = /\$[\d,]+(?:\.\d{2})?/g;
      const prices: number[] = [];
      for (const item of [...pricingItems, ...evidence.filter((e) => e.evidenceType === 'competitor')]) {
        const matches = item.snippet.match(pricePattern);
        if (matches) {
          for (const m of matches) {
            const val = parseFloat(m.replace(/[$,]/g, ''));
            if (val > 0 && val < 10000) prices.push(val);
          }
        }
      }
      const low = prices.length > 0 ? Math.min(...prices) : 0;
      const high = prices.length > 0 ? Math.max(...prices) : 0;
      const priceRange = low > 0 && high > 0 ? `$${low}-$${high}/mo` : 'market-competitive';

      suggestions.push({
        type: 'pricing_strategy',
        title: `Design pricing based on ${priceRange} competitor range`,
        description: `Willingness to pay scored ${scores.willingnessToPay.score}/10. Use competitor pricing data to design an optimal pricing strategy.`,
        evidenceCount: pricingItems.length,
        topEvidence: topEvidenceByType(['pricing', 'competitor']),
        actionPrompt: `Create a pricing strategy based on the competitor pricing data from my market validation (range: ${priceRange}) [NARROW:pricing_strategy]`,
      });
    }

    // 4. Good overall score → wireframes
    if (report.overallScore != null && report.overallScore >= 6) {
      suggestions.push({
        type: 'wireframes',
        title: 'Design wireframes addressing top pain points',
        description: `Overall score is ${report.overallScore}/10. The market is validated — start designing a solution that addresses the real pain points found in research.`,
        evidenceCount: complaintsCount,
        topEvidence: topEvidenceByType(['complaint', 'discussion']),
        actionPrompt: 'Design wireframes for my product that address the top pain points found in my market validation [NARROW:wireframe]',
      });
    }

    // 5. Always suggest GTM strategy
    suggestions.push({
      type: 'go_to_market',
      title: 'Create a go-to-market strategy based on market evidence',
      description: `Use all ${evidence.length} evidence items — competitors, pricing, demand signals — to build an evidence-informed launch strategy.`,
      evidenceCount: evidence.length,
      topEvidence: topEvidenceByType(['competitor', 'pricing', 'complaint']),
      actionPrompt: 'Create a go-to-market strategy based on market evidence from my validation report [NARROW:gtm_strategy]',
    });

    return suggestions;
  }

  /**
   * Parse date strings from search results.
   * Handles relative dates, named months, ISO dates, and various common formats.
   */
  private static parseDate(dateStr: string): Date | null {
    try {
      // Handle relative dates: "3 months ago", "2 days ago", "posted 1 year ago"
      const relativeMatch = dateStr.match(/(\d+)\s+(hour|day|week|month|year)s?\s+ago/i);
      if (relativeMatch) {
        const num = parseInt(relativeMatch[1]);
        const unit = relativeMatch[2].toLowerCase();
        const now = new Date();
        if (unit === 'hour') now.setHours(now.getHours() - num);
        else if (unit === 'day') now.setDate(now.getDate() - num);
        else if (unit === 'week') now.setDate(now.getDate() - num * 7);
        else if (unit === 'month') now.setMonth(now.getMonth() - num);
        else if (unit === 'year') now.setFullYear(now.getFullYear() - num);
        return now;
      }

      // Handle "yesterday", "last week", "last month"
      const lower = dateStr.toLowerCase().trim();
      if (lower === 'yesterday') {
        const d = new Date();
        d.setDate(d.getDate() - 1);
        return d;
      }
      if (lower === 'last week') {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        return d;
      }
      if (lower === 'last month') {
        const d = new Date();
        d.setMonth(d.getMonth() - 1);
        return d;
      }

      // Handle "Mon YYYY" e.g. "Dec 2025", "January 2024"
      const monthYearMatch = dateStr.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{4})\b/i);
      if (monthYearMatch) {
        const parsed = new Date(`${monthYearMatch[1]} 1, ${monthYearMatch[2]}`);
        if (!isNaN(parsed.getTime())) return parsed;
      }

      // Handle "Mon DD, YYYY" e.g. "Dec 15, 2025"
      const fullDateMatch = dateStr.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(\d{4})\b/i);
      if (fullDateMatch) {
        const parsed = new Date(`${fullDateMatch[1]} ${fullDateMatch[2]}, ${fullDateMatch[3]}`);
        if (!isNaN(parsed.getTime())) return parsed;
      }

      // Handle ISO-like: "2025-12-15", "2025/12/15"
      const isoMatch = dateStr.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/);
      if (isoMatch) {
        const parsed = new Date(`${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`);
        if (!isNaN(parsed.getTime())) return parsed;
      }

      // Handle "DD/MM/YYYY" or "MM/DD/YYYY" — ambiguous, assume US format
      const slashMatch = dateStr.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
      if (slashMatch) {
        const parsed = new Date(`${slashMatch[3]}-${slashMatch[1].padStart(2, '0')}-${slashMatch[2].padStart(2, '0')}`);
        if (!isNaN(parsed.getTime())) return parsed;
      }

      // Fallback: try standard date parsing
      const parsed = new Date(dateStr);
      if (!isNaN(parsed.getTime())) return parsed;

      return null;
    } catch {
      return null;
    }
  }

  /**
   * Extract a date from a snippet's text content.
   * Searches for date-like patterns embedded in the search result snippet.
   */
  private static extractDateFromSnippet(snippet: string): Date | null {
    // Try relative dates first: "posted 3 months ago", "submitted 2 days ago"
    const relativeMatch = snippet.match(/(?:posted|submitted|published|updated|edited)\s+(\d+)\s+(hour|day|week|month|year)s?\s+ago/i);
    if (relativeMatch) {
      return this.parseDate(`${relativeMatch[1]} ${relativeMatch[2]}s ago`);
    }

    // Plain relative: "3 months ago", "2 days ago" (without prefix)
    const plainRelative = snippet.match(/\b(\d+)\s+(hour|day|week|month|year)s?\s+ago\b/i);
    if (plainRelative) {
      return this.parseDate(`${plainRelative[1]} ${plainRelative[2]}s ago`);
    }

    // Named month + year: "Dec 2025", "January 2024"
    const monthYear = snippet.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{4})\b/i);
    if (monthYear) {
      return this.parseDate(`${monthYear[1]} ${monthYear[2]}`);
    }

    // Full date: "Dec 15, 2025"
    const fullDate = snippet.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(\d{4})\b/i);
    if (fullDate) {
      return this.parseDate(`${fullDate[1]} ${fullDate[2]}, ${fullDate[3]}`);
    }

    // ISO date: "2025-12-15"
    const isoDate = snippet.match(/\b(\d{4}-\d{1,2}-\d{1,2})\b/);
    if (isoDate) {
      return this.parseDate(isoDate[1]);
    }

    return null;
  }
}
