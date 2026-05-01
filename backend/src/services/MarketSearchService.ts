/**
 * MarketSearchService — Site-specific batch search for market validation
 *
 * Generates targeted search queries across 9 source categories and executes
 * them via SearXNG/Serper with adaptive deepening for underrepresented sources.
 *
 * Branch: 052-market-validation-engine
 */

import { SearXNGService, SerperResponse, TrackingContext } from './SearXNGService';
import { logger } from '../config/logger';
import { EvidenceSourceCategory } from '../models/EvidenceItem';

export interface SearchQuery {
  query: string;
  sourceCategory: EvidenceSourceCategory;
  priority: 'primary' | 'secondary' | 'deepening';
  /** Query tier: 1 = specific with quotes, 2 = broad without quotes, 3 = domain-only */
  tier?: 1 | 2 | 3;
}

export interface RawSearchResult {
  query: string;
  sourceCategory: EvidenceSourceCategory;
  results: Array<{
    title: string;
    url: string;
    snippet: string;
    date?: string;
    position: number;
  }>;
}

// Site prefix for each source category
const SOURCE_SITE_MAP: Record<EvidenceSourceCategory, string> = {
  reddit: 'reddit.com',
  hackernews: 'news.ycombinator.com',
  producthunt: 'producthunt.com',
  g2: 'g2.com',
  capterra: 'capterra.com',
  appstore: 'apps.apple.com',
  playstore: 'play.google.com',
  crunchbase: 'crunchbase.com',
  twitter: 'twitter.com x.com',
  other: '',
};

export class MarketSearchService {
  /**
   * Generate targeted search queries for a startup idea.
   * Uses a 3-tier strategy:
   *   Tier 1: Specific keywords with quotes (highest precision)
   *   Tier 2: Broader terms without quotes (higher recall)
   *   Tier 3: Problem-domain only queries (maximum recall)
   */
  static generateQueries(ideaDescription: string): SearchQuery[] {
    const queries: SearchQuery[] = [];

    const idea = ideaDescription.trim();
    const productKeywords = this.extractProductKeywords(idea);
    const problemKeywords = this.extractProblemKeywords(idea);
    const audienceKeywords = this.extractAudienceKeywords(idea);
    // Domain-only keywords: just the market category, no product specifics
    const domainKeywords = problemKeywords.split(' ').slice(0, 2).join(' ');

    // ── Tier 1: Specific queries with quotes ──────────────────────────

    // Reddit: complaints, discussions
    queries.push({
      query: `${SOURCE_SITE_MAP.reddit} "${problemKeywords}" problem`,
      sourceCategory: 'reddit',
      priority: 'primary',
      tier: 1,
    });
    queries.push({
      query: `${SOURCE_SITE_MAP.reddit} "${productKeywords}" alternative`,
      sourceCategory: 'reddit',
      priority: 'secondary',
      tier: 1,
    });

    // Hacker News: technical discussions
    queries.push({
      query: `${SOURCE_SITE_MAP.hackernews} "${productKeywords}"`,
      sourceCategory: 'hackernews',
      priority: 'primary',
      tier: 1,
    });

    // Product Hunt: product launches
    queries.push({
      query: `${SOURCE_SITE_MAP.producthunt} ${productKeywords}`,
      sourceCategory: 'producthunt',
      priority: 'primary',
      tier: 1,
    });

    // G2: software reviews
    queries.push({
      query: `${SOURCE_SITE_MAP.g2} ${productKeywords} reviews`,
      sourceCategory: 'g2',
      priority: 'primary',
      tier: 1,
    });
    queries.push({
      query: `${SOURCE_SITE_MAP.g2} "${productKeywords}" alternatives`,
      sourceCategory: 'g2',
      priority: 'secondary',
      tier: 1,
    });

    // Capterra: software reviews
    queries.push({
      query: `${SOURCE_SITE_MAP.capterra} ${productKeywords} reviews`,
      sourceCategory: 'capterra',
      priority: 'primary',
      tier: 1,
    });

    // Twitter/X: user complaints
    queries.push({
      query: `${SOURCE_SITE_MAP.twitter} "${problemKeywords}"`,
      sourceCategory: 'twitter',
      priority: 'primary',
      tier: 1,
    });

    // General web: pricing and market size
    queries.push({
      query: `${productKeywords} pricing plans cost`,
      sourceCategory: 'other',
      priority: 'primary',
      tier: 1,
    });
    queries.push({
      query: `${productKeywords} market size 2025 2026`,
      sourceCategory: 'other',
      priority: 'secondary',
      tier: 1,
    });

    // ── Tier 2: Broader queries without quotes ──────────────────────────

    queries.push({
      query: `${SOURCE_SITE_MAP.reddit} ${productKeywords} frustration`,
      sourceCategory: 'reddit',
      priority: 'secondary',
      tier: 2,
    });
    queries.push({
      query: `${SOURCE_SITE_MAP.hackernews} ${productKeywords} discussion`,
      sourceCategory: 'hackernews',
      priority: 'secondary',
      tier: 2,
    });
    queries.push({
      query: `${SOURCE_SITE_MAP.twitter} ${productKeywords} need`,
      sourceCategory: 'twitter',
      priority: 'secondary',
      tier: 2,
    });
    queries.push({
      query: `${productKeywords} software comparison`,
      sourceCategory: 'other',
      priority: 'secondary',
      tier: 2,
    });

    // ── Tier 3: Domain-only queries (maximum recall) ──────────────────

    queries.push({
      query: `${SOURCE_SITE_MAP.reddit} ${domainKeywords} software`,
      sourceCategory: 'reddit',
      priority: 'secondary',
      tier: 3,
    });
    queries.push({
      query: `${SOURCE_SITE_MAP.hackernews} ${domainKeywords}`,
      sourceCategory: 'hackernews',
      priority: 'secondary',
      tier: 3,
    });
    queries.push({
      query: `${domainKeywords} startup tools`,
      sourceCategory: 'other',
      priority: 'secondary',
      tier: 3,
    });

    return queries;
  }

  /**
   * Execute all search queries via SearXNG batch search.
   * Handles failures per-source gracefully (partial results OK).
   */
  static async executeSearches(
    queries: SearchQuery[],
    trackingContext?: TrackingContext,
    onProgress?: (stage: string, source: string, resultsFound: number) => void,
  ): Promise<RawSearchResult[]> {
    const queryStrings = queries.map((q) => q.query);
    const startTime = Date.now();

    logger.info('🔍 MarketSearchService: Starting batch search', {
      totalQueries: queryStrings.length,
      categories: [...new Set(queries.map((q) => q.sourceCategory))],
    });

    // Execute batch (5 concurrent via SearXNGService)
    const batchResults = await SearXNGService.batchSearch(queryStrings, { num: 10 }, trackingContext);

    const results: RawSearchResult[] = [];
    let totalResults = 0;

    for (const query of queries) {
      const response = batchResults.get(query.query);
      if (!response || !response.organic || response.organic.length === 0) {
        results.push({ query: query.query, sourceCategory: query.sourceCategory, results: [] });
        continue;
      }

      const mapped = response.organic.map((r) => ({
        title: r.title,
        url: r.link,
        snippet: r.snippet,
        date: r.date,
        position: r.position,
      }));

      results.push({ query: query.query, sourceCategory: query.sourceCategory, results: mapped });
      totalResults += mapped.length;

      if (onProgress) {
        onProgress('searching', query.sourceCategory, totalResults);
      }
    }

    const elapsed = Date.now() - startTime;
    logger.info('✅ MarketSearchService: Batch search complete', {
      totalResults,
      elapsed: `${elapsed}ms`,
      sourcesWithResults: results.filter((r) => r.results.length > 0).length,
    });

    return results;
  }

  /**
   * Run adaptive deepening for underrepresented sources.
   * If a category has < 2 results, generate broader queries and search again.
   */
  static async deepenUnderrepresented(
    existingResults: RawSearchResult[],
    ideaDescription: string,
    trackingContext?: TrackingContext,
  ): Promise<RawSearchResult[]> {
    // Count results per category
    const countByCategory = new Map<EvidenceSourceCategory, number>();
    for (const result of existingResults) {
      const current = countByCategory.get(result.sourceCategory) || 0;
      countByCategory.set(result.sourceCategory, current + result.results.length);
    }

    // Find underrepresented categories (0 results triggers immediate broadening)
    const deepeningQueries: SearchQuery[] = [];
    const productKeywords = this.extractProductKeywords(ideaDescription);

    for (const [category, count] of countByCategory) {
      if (count === 0 && category !== 'other') {
        const sitePrefix = SOURCE_SITE_MAP[category];
        if (sitePrefix) {
          // Broader query without quotes
          deepeningQueries.push({
            query: `${sitePrefix} ${productKeywords}`,
            sourceCategory: category,
            priority: 'deepening',
          });
        }
      }
    }

    if (deepeningQueries.length === 0) return [];

    logger.info('🔄 MarketSearchService: Deepening underrepresented sources', {
      categories: deepeningQueries.map((q) => q.sourceCategory),
    });

    return this.executeSearches(deepeningQueries, trackingContext);
  }

  /**
   * Retry failed queries for sources that returned 0 results.
   * Generates Tier 2 and Tier 3 queries for those sources and executes them.
   * Cap: 3 retries per source, 30 total additional queries max.
   */
  static async retryFailedQueries(
    failedSources: EvidenceSourceCategory[],
    ideaDescription: string,
    trackingContext?: TrackingContext,
  ): Promise<RawSearchResult[]> {
    if (failedSources.length === 0) return [];

    const productKeywords = this.extractProductKeywords(ideaDescription);
    const problemKeywords = this.extractProblemKeywords(ideaDescription);
    const domainKeywords = problemKeywords.split(' ').slice(0, 2).join(' ');
    const retryQueries: SearchQuery[] = [];

    for (const source of failedSources) {
      const sitePrefix = SOURCE_SITE_MAP[source];
      if (!sitePrefix && source !== 'other') continue;

      // Tier 2: broad without quotes
      retryQueries.push({
        query: sitePrefix ? `${sitePrefix} ${productKeywords}` : `${productKeywords} tool`,
        sourceCategory: source,
        priority: 'deepening',
        tier: 2,
      });
      retryQueries.push({
        query: sitePrefix ? `${sitePrefix} ${problemKeywords} solution` : `${problemKeywords} solution`,
        sourceCategory: source,
        priority: 'deepening',
        tier: 2,
      });

      // Tier 3: domain-only
      retryQueries.push({
        query: sitePrefix ? `${sitePrefix} ${domainKeywords}` : `${domainKeywords} software`,
        sourceCategory: source,
        priority: 'deepening',
        tier: 3,
      });
    }

    // Cap at 30 total additional queries
    const cappedQueries = retryQueries.slice(0, 30);

    logger.info('MarketSearchService: Retrying failed sources', {
      failedSources,
      retryQueryCount: cappedQueries.length,
    });

    return this.executeSearches(cappedQueries, trackingContext);
  }

  /**
   * Get source coverage stats from results.
   */
  static getSourceCoverage(results: RawSearchResult[]): {
    totalResults: number;
    bySource: Record<string, number>;
    sourcesSearched: number;
    sourcesWithResults: number;
  } {
    const bySource: Record<string, number> = {};
    let totalResults = 0;
    const sourcesSearched = new Set<string>();

    for (const result of results) {
      sourcesSearched.add(result.sourceCategory);
      const count = result.results.length;
      bySource[result.sourceCategory] = (bySource[result.sourceCategory] || 0) + count;
      totalResults += count;
    }

    const sourcesWithResults = Object.values(bySource).filter((c) => c > 0).length;

    return { totalResults, bySource, sourcesSearched: sourcesSearched.size, sourcesWithResults };
  }

  /** Common synonyms for search query expansion. */
  private static readonly SYNONYM_MAP: Record<string, string[]> = {
    invoicing: ['billing', 'payment tracking'],
    invoice: ['billing', 'payment'],
    booking: ['reservation', 'scheduling', 'appointment'],
    delivery: ['shipping', 'logistics', 'fulfillment'],
    tracking: ['monitoring', 'analytics'],
    coaching: ['mentoring', 'training'],
    hiring: ['recruiting', 'talent acquisition'],
    freelancer: ['freelance', 'independent contractor'],
    ecommerce: ['online store', 'online shop'],
    marketplace: ['platform', 'exchange'],
    fitness: ['health', 'wellness', 'workout'],
    productivity: ['efficiency', 'task management'],
    crm: ['customer relationship', 'sales management'],
    erp: ['enterprise resource', 'business management'],
    ordering: ['order management', 'food ordering'],
    habit: ['routine', 'behavior tracking'],
  };

  /**
   * Extract product/solution keywords from idea description.
   * Removes filler words, keeps up to 8 meaningful words, and adds synonym expansion.
   */
  private static extractProductKeywords(idea: string): string {
    const stopWords = new Set([
      'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
      'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
      'should', 'may', 'might', 'shall', 'can', 'need', 'dare', 'ought',
      'used', 'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by', 'from',
      'that', 'which', 'who', 'whom', 'this', 'these', 'those', 'am',
      'i', 'me', 'my', 'we', 'our', 'you', 'your', 'he', 'she', 'it',
      'they', 'them', 'its', 'and', 'but', 'or', 'nor', 'not', 'so',
      'very', 'just', 'about', 'want', 'like', 'build', 'create', 'make',
    ]);

    const words = idea
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !stopWords.has(w));

    // Keep up to 8 meaningful words (was 5)
    const coreWords = words.slice(0, 8);

    // Add synonym expansion: for each keyword, also include related terms
    const expanded = new Set(coreWords);
    for (const word of coreWords) {
      const synonyms = this.SYNONYM_MAP[word];
      if (synonyms) {
        // Add the first synonym only to avoid query bloat
        expanded.add(synonyms[0]);
      }
    }

    // Return core words (expanded set might be too long for a search query)
    // Use core + up to 2 synonym additions
    const result = [...coreWords];
    for (const word of expanded) {
      if (!coreWords.includes(word) && result.length < 10) {
        result.push(word);
      }
    }

    return result.join(' ');
  }

  /**
   * Extract problem/pain point keywords from idea description.
   */
  private static extractProblemKeywords(idea: string): string {
    // Take the core of the idea for problem searches
    const keywords = this.extractProductKeywords(idea);
    // Limit to 3 words for tighter matching in quotes
    return keywords.split(' ').slice(0, 3).join(' ');
  }

  /**
   * Extract target audience keywords from idea description.
   * Looks for patterns like "for freelancers", "targeting SMBs", "aimed at developers".
   * Returns the audience term if found, or empty string.
   */
  static extractAudienceKeywords(idea: string): string {
    const lower = idea.toLowerCase();

    // Match "for <audience>" patterns
    const forMatch = lower.match(/\bfor\s+([\w\s-]+?)(?:\s+(?:who|that|which|to|with|struggling|looking|needing)|[.,;!?]|$)/i);
    if (forMatch) {
      const audience = forMatch[1].trim().split(/\s+/).slice(0, 3).join(' ');
      if (audience.length > 2) return audience;
    }

    // Match "targeting <audience>" / "aimed at <audience>"
    const targetMatch = lower.match(/(?:targeting|aimed\s+at|designed\s+for|built\s+for|helps?)\s+([\w\s-]+?)(?:\s+(?:who|that|which|to|with)|[.,;!?]|$)/i);
    if (targetMatch) {
      const audience = targetMatch[1].trim().split(/\s+/).slice(0, 3).join(' ');
      if (audience.length > 2) return audience;
    }

    // Match common audience nouns directly
    const audienceNouns = [
      'freelancers', 'developers', 'designers', 'founders', 'startups',
      'small businesses', 'smbs', 'enterprises', 'teams', 'agencies',
      'marketers', 'creators', 'students', 'teachers', 'coaches',
      'consultants', 'solopreneurs', 'saas', 'ecommerce', 'retailers',
      'healthcare', 'real estate', 'lawyers', 'accountants', 'recruiters',
    ];

    for (const noun of audienceNouns) {
      if (lower.includes(noun)) return noun;
    }

    return '';
  }
}
