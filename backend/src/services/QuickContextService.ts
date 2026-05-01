import { logger } from '../config/logger';
import { SearXNGService } from './SearXNGService';

export interface QuickContextResult {
  queries: string[];
  results: Array<{ title: string; snippet: string; url: string; category: string }>;
  elapsedMs: number;
}

// Stop words to remove from idea keywords
const STOP_WORDS = new Set([
  'i', 'want', 'to', 'build', 'create', 'make', 'develop', 'a', 'an', 'the',
  'that', 'which', 'for', 'with', 'and', 'or', 'of', 'in', 'on', 'is', 'are',
  'my', 'our', 'this', 'will', 'would', 'like', 'need', 'help', 'helps',
]);

/**
 * Quick context search — runs 3 fast web searches before the first agent
 * so it has real market data (competitors, complaints, pricing) from day 1.
 */
export class QuickContextService {

  /**
   * Run 3 quick searches for the user's idea. Returns null on failure.
   * Capped at 2 seconds total.
   */
  static async getQuickContext(userMessage: string): Promise<QuickContextResult | null> {
    const startTime = Date.now();
    try {
      const keywords = this.extractKeywords(userMessage);
      if (keywords.length < 2) return null; // Too vague to search

      const queries = [
        `${keywords} competitors alternatives 2025`,
        `${keywords} user complaints problems reddit`,
        `${keywords} market size pricing`,
      ];

      // Run all 3 in parallel with 2-second total timeout
      const searchPromises = queries.map(async (query, idx) => {
        try {
          const response = await SearXNGService.search(query, { num: 3 });
          const category = ['competitor', 'user pain', 'market data'][idx];
          return (response.organic ?? []).slice(0, 3).map(r => ({
            title: r.title ?? '',
            snippet: (r.snippet ?? '').slice(0, 150),
            url: r.link ?? '',
            category,
          }));
        } catch {
          return [];
        }
      });

      const timeoutPromise = new Promise<null>(resolve => setTimeout(() => resolve(null), 2000));
      const raceResult = await Promise.race([
        Promise.allSettled(searchPromises).then(results =>
          results.flatMap(r => r.status === 'fulfilled' ? r.value : [])
        ),
        timeoutPromise,
      ]);

      if (!raceResult || !Array.isArray(raceResult)) return null;

      // Deduplicate by URL
      const seen = new Set<string>();
      const deduped = raceResult.filter(r => {
        if (!r.url || seen.has(r.url)) return false;
        seen.add(r.url);
        return true;
      });

      const elapsedMs = Date.now() - startTime;
      logger.info('Quick context search completed', {
        queries: queries.length,
        resultCount: deduped.length,
        elapsedMs,
      });

      return { queries, results: deduped, elapsedMs };
    } catch (error) {
      logger.warn('Quick context search failed (non-critical)', {
        error: error instanceof Error ? error.message : String(error),
        elapsedMs: Date.now() - startTime,
      });
      return null;
    }
  }

  /**
   * Format quick context results for injection into agent system prompt.
   */
  static formatForPrompt(context: QuickContextResult): string {
    if (!context.results.length) return '';

    const lines = context.results.map(r =>
      `- [${r.category}] "${r.title}: ${r.snippet}" — ${r.url}`
    );

    return `\nQUICK MARKET CONTEXT (from live search — reference these in your output):\n${lines.join('\n')}\n`;
  }

  /**
   * Extract meaningful keywords from the user's idea description.
   */
  private static extractKeywords(message: string): string {
    return message
      .slice(0, 80)
      .toLowerCase()
      .split(/\s+/)
      .filter(w => w.length > 2 && !STOP_WORDS.has(w))
      .slice(0, 8)
      .join(' ');
  }
}
