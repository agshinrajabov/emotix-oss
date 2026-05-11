/**
 * SearXNG Web Search Service — Resilient Search with Fallback Chain
 *
 * Primary: Self-hosted SearXNG (http://127.0.0.1:8888) — $0/query
 * Fallback 1: Serper API (https://google.serper.dev) — $0.001/query
 * Fallback 2: Tavily API (https://tavily.com) — configurable via TAVILY_API_KEY
 *
 * Resilience features:
 * - Redis cache (15-min TTL) — avoids duplicate queries
 * - Circuit breaker (CLOSED → OPEN → HALF_OPEN) — stops hammering when down
 * - Adaptive request intervals (1.5s → 5s based on error rate)
 * - Automatic Serper fallback when SearXNG circuit is open
 *
 * Engines: Brave + DuckDuckGo + Startpage + Wikipedia + Bing + Qwant + Mojeek + Yahoo
 * SearXNG runs on http://127.0.0.1:8888 (Docker, internal only)
 *
 * Branch: 020-searxng-replace
 */

import axios from 'axios';
import { tavily } from '@tavily/core';
import { logger } from '../config/logger';
import { redis } from '../config/redis';
import { config } from '../config/env';
import { CostTrackingService } from './CostTrackingService';

// ─── Re-exported interfaces (identical to SerperService — callers unchanged) ───

export interface SerperSearchResult {
  title: string;
  link: string;
  snippet: string;
  position: number;
  date?: string;
  sitelinks?: Array<{ title: string; link: string }>;
  attributes?: Record<string, string>;
}

export interface SerperKnowledgeGraph {
  title: string;
  type?: string;
  website?: string;
  description?: string;
  attributes?: Record<string, string>;
}

export interface SerperPeopleAlsoAsk {
  question: string;
  snippet: string;
  title: string;
  link: string;
}

export interface SerperResponse {
  searchParameters: {
    q: string;
    gl?: string;
    hl?: string;
    type: string;
  };
  organic: SerperSearchResult[];
  knowledgeGraph?: SerperKnowledgeGraph;
  peopleAlsoAsk?: SerperPeopleAlsoAsk[];
  relatedSearches?: Array<{ query: string }>;
}

export interface SerperSearchOptions {
  /** Country code (e.g., 'us', 'uk', 'de') */
  gl?: string;
  /** Language code (e.g., 'en', 'de', 'fr') */
  hl?: string;
  /** Number of results to return (SearXNG returns all; we slice) */
  num?: number;
  /** Enable autocorrect (unused by SearXNG, kept for interface compatibility) */
  autocorrect?: boolean;
  /** Page number */
  page?: number;
  /** Date range filter (Serper tbs syntax — mapped to SearXNG time_range) */
  tbs?: string;
}

export interface TrackingContext {
  workspaceId?: string;
  agentId?: string;
  taskId?: string;
}

// ─── SearXNG-internal types (not exported — implementation detail) ─────────────

interface SearXNGResult {
  url: string;
  title: string;
  content: string;
  engine: string;
  engines?: string[];
  positions?: number[];
  score?: number;
  template?: string;
  category?: string;
  publishedDate?: string;
}

interface SearXNGRawResponse {
  query: string;
  number_of_results: number;
  results: SearXNGResult[];
  answers: string[];
  suggestions: string[];
  corrections: string[];
  infoboxes: unknown[];
  unresponsive_engines: unknown[];
}

// ─── Circuit breaker state ──────────────────────────────────────────────────────

type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

// ─── tbs → SearXNG time_range mapping ────────────────────────────────────────

const TBS_TO_TIME_RANGE: Record<string, string> = {
  'qdr:d': 'day',
  'qdr:w': 'week',
  'qdr:m': 'month',
  'qdr:y': 'year',
};

/**
 * SearXNG Web Search Service — Resilient, with cache + circuit breaker + Serper fallback.
 * Drop-in replacement for SerperService with identical public interface.
 */
export class SearXNGService {
  private static readonly BASE_URL = 'http://127.0.0.1:8888';
  private static readonly DEFAULT_OPTIONS: SerperSearchOptions = {
    gl: 'us',
    hl: 'en',
    num: 10,
    autocorrect: true,
  };

  // ─── Rate limiting (adaptive) ───────────────────────────────────────────────

  private static lastRequestTime: number = 0;
  private static readonly BASE_INTERVAL_MS = 1500;
  private static currentIntervalMs: number = 1500;
  private static requestQueue: Promise<void> = Promise.resolve();

  // ─── Adaptive interval tracking ─────────────────────────────────────────────

  private static readonly RECENT_WINDOW = 10;
  private static recentResults: boolean[] = []; // true = success, false = failure
  private static consecutiveSuccesses: number = 0;

  // ─── Circuit breaker ────────────────────────────────────────────────────────

  private static circuitState: CircuitState = 'CLOSED';
  private static consecutiveFailures: number = 0;
  private static readonly FAILURE_THRESHOLD = 3;
  private static readonly RECOVERY_TIMEOUT_MS = 60_000; // 60s in OPEN before HALF_OPEN
  private static circuitOpenedAt: number = 0;

  // ─── Redis cache ────────────────────────────────────────────────────────────

  private static readonly CACHE_PREFIX = 'search:';
  private static readonly CACHE_TTL_SECONDS = 3600; // 1 hour — longer cache reduces engine rate limiting

  // ─── Private helpers ────────────────────────────────────────────────────────

  private static async waitForRateLimit(): Promise<void> {
    return new Promise((resolve) => {
      this.requestQueue = this.requestQueue.then(async () => {
        const now = Date.now();
        const timeSinceLastRequest = now - this.lastRequestTime;

        if (timeSinceLastRequest < this.currentIntervalMs) {
          const waitTime = this.currentIntervalMs - timeSinceLastRequest;
          await new Promise((r) => setTimeout(r, waitTime));
        }

        this.lastRequestTime = Date.now();
        resolve();
      });
    });
  }

  /**
   * Track success/failure and adjust request interval dynamically.
   */
  private static recordResult(success: boolean): void {
    this.recentResults.push(success);
    if (this.recentResults.length > this.RECENT_WINDOW) {
      this.recentResults.shift();
    }

    if (success) {
      this.consecutiveSuccesses++;
      this.consecutiveFailures = 0;
    } else {
      this.consecutiveSuccesses = 0;
      this.consecutiveFailures++;
    }

    // Adaptive interval: increase on errors, decrease on sustained success
    const failureCount = this.recentResults.filter((r) => !r).length;
    const failureRate = this.recentResults.length > 0 ? failureCount / this.recentResults.length : 0;

    if (failureRate > 0.6) {
      this.currentIntervalMs = 5000;
    } else if (failureRate > 0.3) {
      this.currentIntervalMs = 3000;
    } else if (this.consecutiveSuccesses >= 5) {
      this.currentIntervalMs = this.BASE_INTERVAL_MS;
    }

    // Circuit breaker transitions
    if (this.consecutiveFailures >= this.FAILURE_THRESHOLD && this.circuitState === 'CLOSED') {
      this.circuitState = 'OPEN';
      this.circuitOpenedAt = Date.now();
      logger.error('🔴 Search circuit breaker OPEN — switching to Serper fallback', {
        consecutiveFailures: this.consecutiveFailures,
        recoveryIn: `${this.RECOVERY_TIMEOUT_MS / 1000}s`,
      });
    }

    if (success && this.circuitState === 'HALF_OPEN') {
      this.circuitState = 'CLOSED';
      this.consecutiveFailures = 0;
      logger.info('🟢 Search circuit breaker CLOSED — SearXNG recovered');
    }

    if (!success && this.circuitState === 'HALF_OPEN') {
      this.circuitState = 'OPEN';
      this.circuitOpenedAt = Date.now();
      logger.warn('🔴 Search circuit breaker re-OPENED — HALF_OPEN probe failed');
    }
  }

  /**
   * Check if we should attempt SearXNG or go straight to Serper.
   */
  private static shouldUseSearXNG(): boolean {
    if (this.circuitState === 'CLOSED') return true;

    if (this.circuitState === 'OPEN') {
      const elapsed = Date.now() - this.circuitOpenedAt;
      if (elapsed >= this.RECOVERY_TIMEOUT_MS) {
        this.circuitState = 'HALF_OPEN';
        logger.info('🟡 Search circuit breaker HALF_OPEN — testing SearXNG with probe request');
        return true;
      }
      return false;
    }

    // HALF_OPEN — allow one probe
    return true;
  }

  // ─── Cache helpers ──────────────────────────────────────────────────────────

  private static buildCacheKey(query: string, options: SerperSearchOptions): string {
    const normalized = query.toLowerCase().trim().replace(/\s+/g, ' ');
    const parts = [normalized, options.gl || 'us', options.hl || 'en', options.num || 10, options.page || 1, options.tbs || ''];
    return `${this.CACHE_PREFIX}${Buffer.from(parts.join('|')).toString('base64url')}`;
  }

  private static async getCached(key: string): Promise<SerperResponse | null> {
    try {
      const cached = await redis.get(key);
      if (cached) {
        logger.info('📦 Search cache HIT', { key: key.substring(0, 30) });
        return JSON.parse(cached) as SerperResponse;
      }
    } catch (err) {
      logger.warn('⚠️ Redis cache read failed', { error: err instanceof Error ? err.message : 'Unknown' });
    }
    return null;
  }

  private static async setCache(key: string, data: SerperResponse): Promise<void> {
    try {
      await redis.setex(key, this.CACHE_TTL_SECONDS, JSON.stringify(data));
    } catch (err) {
      logger.warn('⚠️ Redis cache write failed', { error: err instanceof Error ? err.message : 'Unknown' });
    }
  }

  // ─── Result mapping ─────────────────────────────────────────────────────────

  private static mapToSerperResponse(raw: SearXNGRawResponse, query: string): SerperResponse {
    const organic: SerperSearchResult[] = raw.results.map((r, idx) => ({
      title: r.title,
      link: r.url,
      snippet: r.content,
      position: idx + 1,
      ...(r.publishedDate ? { date: r.publishedDate } : {}),
    }));

    const relatedSearches =
      raw.suggestions && raw.suggestions.length > 0
        ? raw.suggestions.map((s) => ({ query: s }))
        : undefined;

    const knowledgeGraph =
      raw.infoboxes && raw.infoboxes.length > 0
        ? (() => {
            const box = raw.infoboxes[0] as Record<string, unknown>;
            return {
              title: (box['infobox'] as string) || '',
              description: (box['content'] as string) || undefined,
              website: (box['urls'] as Array<{ url: string }>)?.[0]?.url || undefined,
            } as SerperKnowledgeGraph;
          })()
        : undefined;

    const peopleAlsoAsk =
      raw.answers && raw.answers.length > 0
        ? raw.answers.map((a) => ({
            question: a,
            snippet: '',
            title: '',
            link: '',
          }))
        : undefined;

    return {
      searchParameters: { q: query, type: 'searxng' },
      organic,
      ...(knowledgeGraph ? { knowledgeGraph } : {}),
      ...(peopleAlsoAsk ? { peopleAlsoAsk } : {}),
      ...(relatedSearches ? { relatedSearches } : {}),
    };
  }

  private static formatResultsForAI(results: SerperResponse): string {
    let output = '';

    if (results.knowledgeGraph) {
      const kg = results.knowledgeGraph;
      output += `## Knowledge Graph\n`;
      output += `**${kg.title}**`;
      if (kg.type) output += ` (${kg.type})`;
      output += '\n';
      if (kg.website) output += `Website: ${kg.website}\n`;
      if (kg.description) output += `${kg.description}\n`;
      if (kg.attributes) {
        Object.entries(kg.attributes).forEach(([key, value]) => {
          output += `- ${key}: ${value}\n`;
        });
      }
      output += '\n';
    }

    if (results.organic && results.organic.length > 0) {
      output += `## Search Results\n\n`;
      results.organic.forEach((result, idx) => {
        output += `### ${idx + 1}. ${result.title}\n`;
        output += `**URL:** ${result.link}\n`;
        output += `${result.snippet}\n`;
        if (result.date) output += `*Published: ${result.date}*\n`;
        if (result.attributes) {
          Object.entries(result.attributes).forEach(([key, value]) => {
            output += `- ${key}: ${value}\n`;
          });
        }
        output += '\n';
      });
    }

    if (results.peopleAlsoAsk && results.peopleAlsoAsk.length > 0) {
      output += `## Related Questions\n\n`;
      results.peopleAlsoAsk.forEach((paa) => {
        output += `**Q: ${paa.question}**\n`;
        if (paa.snippet) output += `${paa.snippet}\n`;
        if (paa.link) output += `Source: [${paa.title}](${paa.link})\n`;
        output += '\n';
      });
    }

    if (results.relatedSearches && results.relatedSearches.length > 0) {
      output += `## Related Searches\n`;
      results.relatedSearches.forEach((rs) => {
        output += `- ${rs.query}\n`;
      });
    }

    return output || 'No search results found.';
  }

  // ─── Cost tracking ──────────────────────────────────────────────────────────

  private static async trackCost(context: TrackingContext, latencyMs: number, provider: 'searxng' | 'serper' | 'tavily'): Promise<void> {
    try {
      await CostTrackingService.logApiCall({
        workspaceId: context.workspaceId,
        agentId: context.agentId,
        taskId: context.taskId,
        apiType: provider,
        model: `${provider}-search`,
        endpoint: '/search',
        inputTokens: 1,
        outputTokens: 0,
        executionTimeMs: latencyMs,
      });
    } catch (error) {
      logger.warn(`⚠️ Failed to track ${provider} cost`, {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  // ─── SearXNG direct search (no fallback) ────────────────────────────────────

  private static async searchSearXNG(
    query: string,
    searchOptions: SerperSearchOptions
  ): Promise<SerperResponse> {
    await this.waitForRateLimit();

    // Strip site: prefixes — Brave/DuckDuckGo/Bing ignore them.
    // Replace with domain keyword for better cross-engine compatibility.
    let cleanQuery = query;
    const siteMatch = query.match(/site:(\S+)\s*/);
    if (siteMatch) {
      const domain = siteMatch[1].replace(/^www\./, '');
      cleanQuery = query.replace(/site:\S+\s*/, `${domain} `).trim();
    }

    const params: Record<string, string> = {
      q: cleanQuery,
      format: 'json',
      categories: 'general',
      language: searchOptions.hl || 'en',
      safesearch: '0',
      pageno: String(searchOptions.page || 1),
    };

    if (searchOptions.tbs && TBS_TO_TIME_RANGE[searchOptions.tbs]) {
      params['time_range'] = TBS_TO_TIME_RANGE[searchOptions.tbs];
    }

    const response = await axios.get<SearXNGRawResponse>(
      `${this.BASE_URL}/search`,
      { params, timeout: 15000 }
    );

    const unresponsiveEngines = response.data.unresponsive_engines ?? [];
    if (unresponsiveEngines.length > 0) {
      logger.warn('⚠️ SearXNG unresponsive engines', { engines: unresponsiveEngines });
    }

    const mapped = this.mapToSerperResponse(response.data, query);

    // Fail fast: zero results AND engines are unresponsive
    if (mapped.organic.length === 0 && unresponsiveEngines.length > 0) {
      const engineList = unresponsiveEngines
        .map((e: unknown) => Array.isArray(e) ? `${e[0]}: ${e[1]}` : String(e))
        .join(', ');
      throw new Error(`SearXNG returned 0 results — all engines unresponsive: ${engineList}`);
    }

    if (searchOptions.num && mapped.organic.length > searchOptions.num) {
      mapped.organic = mapped.organic.slice(0, searchOptions.num);
    }

    return mapped;
  }

  // ─── Serper fallback search ─────────────────────────────────────────────────

  private static async searchSerper(
    query: string,
    searchOptions: SerperSearchOptions
  ): Promise<SerperResponse> {
    const apiKey = config.serper?.apiKey;
    if (!apiKey) {
      throw new Error('Serper API key not configured — cannot fall back from SearXNG');
    }

    logger.info('🔄 Falling back to Serper API', { query: query.substring(0, 50) });

    const response = await axios.post<SerperResponse>(
      'https://google.serper.dev/search',
      {
        q: query,
        gl: searchOptions.gl,
        hl: searchOptions.hl,
        num: searchOptions.num,
        autocorrect: searchOptions.autocorrect,
        page: searchOptions.page,
        tbs: searchOptions.tbs,
      },
      {
        headers: {
          'X-API-KEY': apiKey,
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      }
    );

    // Mark provider in response
    if (response.data.searchParameters) {
      response.data.searchParameters.type = 'serper-fallback';
    }

    return response.data;
  }

  // ─── Tavily fallback search ─────────────────────────────────────────────────

  private static async searchTavily(
    query: string,
    searchOptions: SerperSearchOptions
  ): Promise<SerperResponse> {
    const apiKey = config.tavily?.apiKey;
    if (!apiKey) {
      throw new Error('Tavily API key not configured — cannot fall back to Tavily');
    }

    logger.info('🔄 Falling back to Tavily API', { query: query.substring(0, 50) });

    const client = tavily({ apiKey });

    const response = await client.search(query, {
      maxResults: searchOptions.num || 10,
      searchDepth: 'basic',
      topic: 'general',
    });

    const organic: SerperSearchResult[] = (response.results || []).map((r, idx) => ({
      title: r.title,
      link: r.url,
      snippet: r.content,
      position: idx + 1,
    }));

    return {
      searchParameters: { q: query, type: 'tavily-fallback' },
      organic,
    };
  }

  // ─── Public API (identical signatures to SerperService) ─────────────────────

  /**
   * Perform a web search with resilient fallback chain:
   * 1. Check Redis cache
   * 2. Try SearXNG (if circuit is not OPEN)
   * 3. Fall back to Serper API on failure
   * 4. Fall back to Tavily API if Serper also fails
   */
  static async search(
    query: string,
    options: SerperSearchOptions = {},
    trackingContext?: TrackingContext
  ): Promise<SerperResponse> {
    const startTime = Date.now();
    const searchOptions = { ...this.DEFAULT_OPTIONS, ...options };

    // 1. Check Redis cache first
    const cacheKey = this.buildCacheKey(query, searchOptions);
    const cached = await this.getCached(cacheKey);
    if (cached) {
      if (trackingContext?.workspaceId) {
        await this.trackCost(trackingContext, Date.now() - startTime, 'searxng');
      }
      return cached;
    }

    logger.info('🔍 Search started', {
      query: query.substring(0, 100),
      circuitState: this.circuitState,
      intervalMs: this.currentIntervalMs,
    });

    // 2. Try SearXNG (if circuit allows)
    if (this.shouldUseSearXNG()) {
      try {
        const result = await this.searchSearXNG(query, searchOptions);
        const latency = Date.now() - startTime;

        this.recordResult(true);

        logger.info('✅ SearXNG search completed', {
          query: query.substring(0, 50),
          resultsCount: result.organic.length,
          latency: `${latency}ms`,
          provider: 'searxng',
        });

        // Cache the successful result
        await this.setCache(cacheKey, result);

        if (trackingContext?.workspaceId) {
          await this.trackCost(trackingContext, latency, 'searxng');
        }

        return result;
      } catch (searxngError) {
        const errMsg = searxngError instanceof Error ? searxngError.message : String(searxngError);
        this.recordResult(false);

        logger.warn('⚠️ SearXNG search failed, attempting Serper fallback', {
          query: query.substring(0, 50),
          error: errMsg,
          circuitState: this.circuitState,
        });
      }
    } else {
      logger.info('⏭️ Skipping SearXNG — circuit breaker is OPEN', {
        query: query.substring(0, 50),
        openFor: `${Math.round((Date.now() - this.circuitOpenedAt) / 1000)}s`,
      });
    }

    // 3. Fall back to Serper API
    let serperErrorMsg = '';
    try {
      const result = await this.searchSerper(query, searchOptions);
      const latency = Date.now() - startTime;

      logger.info('✅ Serper fallback search completed', {
        query: query.substring(0, 50),
        resultsCount: result.organic?.length || 0,
        latency: `${latency}ms`,
        provider: 'serper-fallback',
      });

      // Cache the Serper result too
      await this.setCache(cacheKey, result);

      if (trackingContext?.workspaceId) {
        await this.trackCost(trackingContext, latency, 'serper');
      }

      return result;
    } catch (serperError) {
      serperErrorMsg = serperError instanceof Error ? serperError.message : String(serperError);

      logger.warn('⚠️ Serper fallback failed, attempting Tavily fallback', {
        query: query.substring(0, 50),
        error: serperErrorMsg,
      });
    }

    // 4. Fall back to Tavily API (third-tier)
    try {
      const result = await this.searchTavily(query, searchOptions);
      const latency = Date.now() - startTime;

      logger.info('✅ Tavily fallback search completed', {
        query: query.substring(0, 50),
        resultsCount: result.organic?.length || 0,
        latency: `${latency}ms`,
        provider: 'tavily-fallback',
      });

      await this.setCache(cacheKey, result);

      if (trackingContext?.workspaceId) {
        await this.trackCost(trackingContext, latency, 'tavily');
      }

      return result;
    } catch (tavilyError) {
      const latency = Date.now() - startTime;
      const tavilyErrMsg = tavilyError instanceof Error ? tavilyError.message : String(tavilyError);

      logger.error('❌ All search providers failed (SearXNG, Serper, Tavily)', {
        query: query.substring(0, 50),
        serperError: serperErrorMsg,
        tavilyError: tavilyErrMsg,
        latency: `${latency}ms`,
      });

      throw new Error(`Search unavailable — SearXNG circuit ${this.circuitState}, Serper failed: ${serperErrorMsg}, Tavily failed: ${tavilyErrMsg}`);
    }
  }

  /**
   * Search and format results for AI consumption.
   * Returns a markdown-formatted string suitable for AI context injection.
   */
  static async searchForAI(
    query: string,
    options: SerperSearchOptions = {},
    trackingContext?: TrackingContext
  ): Promise<string> {
    const results = await this.search(query, options, trackingContext);
    return this.formatResultsForAI(results);
  }

  /**
   * Perform multiple searches in parallel (batch search).
   * Max 5 concurrent; individual failures are logged and excluded (not thrown).
   */
  static async batchSearch(
    queries: string[],
    options: SerperSearchOptions = {},
    trackingContext?: TrackingContext
  ): Promise<Map<string, SerperResponse>> {
    const results = new Map<string, SerperResponse>();

    const batchSize = 5;
    for (let i = 0; i < queries.length; i += batchSize) {
      const batch = queries.slice(i, i + batchSize);
      const promises = batch.map(async (query) => {
        try {
          const result = await this.search(query, options, trackingContext);
          results.set(query, result);
        } catch (error) {
          logger.warn(`⚠️ Batch search failed for query: ${query.substring(0, 50)}`, {
            error: error instanceof Error ? error.message : 'Unknown',
          });
        }
      });
      await Promise.all(promises);
    }

    return results;
  }

  /**
   * Search and return BOTH formatted AI text AND structured source references.
   * Identical return type to SerperService.searchWithSources().
   */
  static async searchWithSources(
    query: string,
    options: SerperSearchOptions = {},
    trackingContext?: TrackingContext
  ): Promise<{ text: string; sources: Array<{ title: string; url: string; snippet: string }> }> {
    const results = await this.search(query, options, trackingContext);
    const text = this.formatResultsForAI(results);

    const sources: Array<{ title: string; url: string; snippet: string }> = [];
    if (results.organic) {
      for (const result of results.organic) {
        sources.push({
          title: result.title,
          url: result.link,
          snippet: result.snippet,
        });
      }
    }

    return { text, sources };
  }

  /**
   * Get current circuit breaker and health status.
   */
  static getHealthStatus(): {
    circuitState: CircuitState;
    currentIntervalMs: number;
    recentErrorRate: number;
    consecutiveFailures: number;
  } {
    const failureCount = this.recentResults.filter((r) => !r).length;
    return {
      circuitState: this.circuitState,
      currentIntervalMs: this.currentIntervalMs,
      recentErrorRate: this.recentResults.length > 0 ? failureCount / this.recentResults.length : 0,
      consecutiveFailures: this.consecutiveFailures,
    };
  }
}
