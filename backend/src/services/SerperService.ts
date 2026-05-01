/**
 * 🔍 Serper Web Search Service
 * 
 * Cost-effective Google Search API integration.
 * 25-100x cheaper than OpenAI Responses API.
 * 
 * Pricing (as of Dec 2024):
 * - $1.00 per 1K queries (50K tier)
 * - $0.30 per 1K queries (12.5M tier)
 * - Free: 2,500 queries/month
 */

import axios from 'axios';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { CostTrackingService } from './CostTrackingService';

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
  /** Number of results (1-100) */
  num?: number;
  /** Enable autocorrect */
  autocorrect?: boolean;
  /** Page number */
  page?: number;
  /** Date range filter */
  tbs?: string;
}

export interface TrackingContext {
  workspaceId?: string;
  agentId?: string;
  taskId?: string;
}

/**
 * Serper Web Search Service
 */
export class SerperService {
  private static readonly API_URL = 'https://google.serper.dev/search';
  private static readonly DEFAULT_OPTIONS: SerperSearchOptions = {
    gl: 'us',
    hl: 'en',
    num: 10,
    autocorrect: true,
  };

  // Cost per query (based on 50K tier = $50 for 50,000 queries = $1.00/1K)
  // For accurate tracking, we use $0.001 per query
  private static readonly COST_PER_QUERY = 0.001; // $0.001 per query = $1.00/1K

  // 🛡️ Rate limiting: Free tier allows 1 req/sec
  private static lastRequestTime: number = 0;
  private static readonly MIN_REQUEST_INTERVAL_MS = 1500; // 1.5 seconds between requests (safe margin)
  private static requestQueue: Promise<void> = Promise.resolve();

  /**
   * Wait for rate limit (ensures sequential requests with delay)
   */
  private static async waitForRateLimit(): Promise<void> {
    return new Promise((resolve) => {
      this.requestQueue = this.requestQueue.then(async () => {
        const now = Date.now();
        const timeSinceLastRequest = now - this.lastRequestTime;
        
        if (timeSinceLastRequest < this.MIN_REQUEST_INTERVAL_MS) {
          const waitTime = this.MIN_REQUEST_INTERVAL_MS - timeSinceLastRequest;
          await new Promise(r => setTimeout(r, waitTime));
        }
        
        this.lastRequestTime = Date.now();
        resolve();
      });
    });
  }

  /**
   * Perform a Google search using Serper API
   */
  static async search(
    query: string,
    options: SerperSearchOptions = {},
    trackingContext?: TrackingContext
  ): Promise<SerperResponse> {
    const startTime = Date.now();
    
    try {
      const searchOptions = { ...this.DEFAULT_OPTIONS, ...options };
      
      // 🛡️ Wait for rate limit before making request
      await this.waitForRateLimit();
      
      logger.info('🔍 Serper search started', {
        query: query.substring(0, 100),
        options: searchOptions,
      });

      const response = await axios.post<SerperResponse>(
        this.API_URL,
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
            'X-API-KEY': config.serper.apiKey,
            'Content-Type': 'application/json',
          },
          timeout: 30000, // 30 second timeout
        }
      );

      const latency = Date.now() - startTime;
      
      logger.info('✅ Serper search completed', {
        query: query.substring(0, 50),
        resultsCount: response.data.organic?.length || 0,
        hasKnowledgeGraph: !!response.data.knowledgeGraph,
        latency: `${latency}ms`,
      });

      // 💰 Track cost
      if (trackingContext?.workspaceId) {
        await this.trackCost(trackingContext, latency);
      }

      return response.data;
    } catch (error) {
      const latency = Date.now() - startTime;
      
      if (axios.isAxiosError(error)) {
        logger.error('❌ Serper search failed', {
          query: query.substring(0, 50),
          status: error.response?.status,
          statusText: error.response?.statusText,
          error: error.message,
          latency: `${latency}ms`,
        });
        
        if (error.response?.status === 401) {
          throw new Error('Serper API key is invalid');
        }
        if (error.response?.status === 429) {
          throw new Error('Serper rate limit exceeded');
        }
        if (error.response?.status === 402) {
          throw new Error('Serper credits exhausted');
        }
      }
      
      throw error;
    }
  }

  /**
   * Search and format results for AI consumption
   * Returns a markdown-formatted string suitable for AI context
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
   * Perform multiple searches in parallel (batch search)
   * More efficient for competitor research
   */
  static async batchSearch(
    queries: string[],
    options: SerperSearchOptions = {},
    trackingContext?: TrackingContext
  ): Promise<Map<string, SerperResponse>> {
    const results = new Map<string, SerperResponse>();
    
    // Execute in parallel with rate limiting (max 5 concurrent)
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
   * Format search results for AI consumption
   */
  private static formatResultsForAI(results: SerperResponse): string {
    let output = '';

    // Knowledge Graph (if available)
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

    // Organic Results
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

    // People Also Ask
    if (results.peopleAlsoAsk && results.peopleAlsoAsk.length > 0) {
      output += `## Related Questions\n\n`;
      results.peopleAlsoAsk.forEach((paa) => {
        output += `**Q: ${paa.question}**\n`;
        output += `${paa.snippet}\n`;
        output += `Source: [${paa.title}](${paa.link})\n\n`;
      });
    }

    // Related Searches
    if (results.relatedSearches && results.relatedSearches.length > 0) {
      output += `## Related Searches\n`;
      results.relatedSearches.forEach((rs) => {
        output += `- ${rs.query}\n`;
      });
    }

    return output || 'No search results found.';
  }

  /**
   * Track Serper API cost
   */
  private static async trackCost(
    context: TrackingContext,
    latencyMs: number
  ): Promise<void> {
    try {
      await CostTrackingService.logApiCall({
        workspaceId: context.workspaceId,
        agentId: context.agentId,
        taskId: context.taskId,
        apiType: 'serper',
        model: 'serper-search',
        endpoint: '/search',
        inputTokens: 1, // 1 query = 1 credit
        outputTokens: 0,
        executionTimeMs: latencyMs,
      });

      logger.info('💰 Serper cost tracked', {
        cost: `$${this.COST_PER_QUERY.toFixed(4)}`,
        workspaceId: context.workspaceId,
      });
    } catch (error) {
      logger.warn('⚠️ Failed to track Serper cost', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  /**
   * Search and return BOTH formatted AI text AND structured source references.
   * This preserves URLs and metadata that searchForAI() loses during formatting.
   */
  static async searchWithSources(
    query: string,
    options: SerperSearchOptions = {},
    trackingContext?: TrackingContext
  ): Promise<{ text: string; sources: Array<{ title: string; url: string; snippet: string }> }> {
    const results = await this.search(query, options, trackingContext);
    const text = this.formatResultsForAI(results);

    // Extract structured sources from organic results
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
   * Check remaining credits (requires manual tracking since Serper doesn't expose this in API)
   */
  static getEstimatedCreditsRemaining(): string {
    return 'Check https://serper.dev/dashboard for remaining credits';
  }
}
