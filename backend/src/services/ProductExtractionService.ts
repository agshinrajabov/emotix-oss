/**
 * Product Extraction Service
 *
 * Detects URLs in user prompts, fetches page content, extracts structured
 * product data via AI, and builds ProductProfile objects for context injection
 * into the intent classifier and agent prompts.
 *
 * Design principles:
 * - Zero new dependencies (uses native fetch + Gemini + SearXNG)
 * - Never throws — returns null on total failure
 * - 15-second total timeout for extraction pipeline
 * - AI-driven extraction (not fragile CSS selectors)
 */
import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { SearXNGService } from './SearXNGService';
import { productProfileSchema } from '../schemas/product-profile.schema';
import { getTldCountry } from '../utils/tldCountryMap';
import type {
  ProductProfile,
  AppStoreMetadata,
  PlayStoreMetadata,
  SiteStructure,
  UrlType,
  ExtractionSource,
  UrlExtractionResult,
} from '../types/product-profile.types';

// URL regex: matches http/https URLs including paths, query strings, fragments
const URL_REGEX = /https?:\/\/[^\s<>"')\]},]+/gi;

const EXTRACTION_TIMEOUT_MS = 15_000;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_PAGE_CONTENT_CHARS = 15_000;
const MAX_AI_INPUT_CHARS = 10_000;
const MAX_SERIALIZED_CHARS = 6_000;

export class ProductExtractionService {

  // ── URL Detection (T004) ──────────────────────────────────────────────

  /**
   * Extract all URLs from a user prompt string.
   * Uses generic URL regex — no hardcoded domain list.
   */
  static detectUrls(prompt: string): string[] {
    const matches = prompt.match(URL_REGEX);
    if (!matches) return [];
    // Deduplicate and clean trailing punctuation
    const cleaned = matches.map(u => u.replace(/[.,;:!?)]+$/, ''));
    return [...new Set(cleaned)];
  }

  // ── URL Type Detection (T005) ─────────────────────────────────────────

  /**
   * Classify a URL by its domain structure.
   * This is structural detection (app store vs website), not product-specific.
   */
  static detectUrlType(url: string): UrlType {
    try {
      const hostname = new URL(url).hostname.toLowerCase();
      if (hostname.includes('apps.apple.com') || hostname.includes('itunes.apple.com')) {
        return 'app_store';
      }
      if (hostname.includes('play.google.com')) {
        return 'play_store';
      }
      return 'website';
    } catch {
      return 'other';
    }
  }

  // ── Page Content Fetching (T006) ──────────────────────────────────────

  /**
   * Fetch a URL and strip HTML to plain text.
   * Pattern from heuristicEvaluationTool.ts:fetchUrlContent().
   */
  private static async fetchPageContent(url: string): Promise<string | null> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; EmotixBot/1.0)',
          'Accept': 'text/html,application/xhtml+xml',
        },
      });
      clearTimeout(timeout);

      if (!response.ok) {
        logger.warn('⚠️ URL fetch failed', { url, status: response.status });
        return null;
      }

      const html = await response.text();
      const textContent = html
        .replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gm, '')
        .replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gm, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .substring(0, MAX_PAGE_CONTENT_CHARS);

      return textContent || null;
    } catch (error) {
      logger.warn('⚠️ URL fetch error', {
        url,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return null;
    }
  }

  // ── AI-Powered Structured Extraction (T007) ───────────────────────────

  /**
   * Extract structured product data from raw page text using Gemini.
   */
  private static async extractStructuredData(
    rawContent: string,
    url: string,
    urlType: UrlType,
  ): Promise<Partial<ProductProfile>> {
    const truncated = rawContent.substring(0, MAX_AI_INPUT_CHARS);

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'Product Data Extraction',
        taskDescription: 'Extract structured product information from webpage text',
        systemPrompt: `You are a product data extractor. Analyze the webpage text and extract structured product information.
Return ONLY valid JSON. Ensure all string values are properly JSON-escaped.
If a field cannot be determined, omit it or use null.`,
        userPrompt: `Extract product information from this ${urlType} page (${url}):

---
${truncated}
---

Return JSON with these fields:
{
  "name": "Product name",
  "description": "One-line product description (max 200 chars)",
  "category": "Product category (e.g., fitness, fintech, productivity, e-commerce)",
  "features": ["feature1", "feature2", ...],  // max 10 features
  "pricingTiers": [{"name": "Free", "price": "$0", "features": ["feat1"]}],  // if visible
  "isProduct": true  // false if this is NOT a product page (e.g., Wikipedia, news)
}`,
        forceModel: 'gemini-flash',
        priority: 'speed',
        temperature: 0.1,
        jsonMode: true,
        maxTokens: 800,
      });

      const parsed = JSON.parse(response.content);

      // Non-product page detection (T024)
      if (parsed.isProduct === false) {
        logger.info('🔍 URL classified as non-product page', { url, urlType });
        return {};
      }

      return {
        name: parsed.name || undefined,
        description: parsed.description || undefined,
        category: parsed.category || undefined,
        features: Array.isArray(parsed.features) ? parsed.features.slice(0, 10) : [],
        pricingTiers: Array.isArray(parsed.pricingTiers)
          ? parsed.pricingTiers.slice(0, 5).map((t: any) => ({
              name: String(t.name || ''),
              price: String(t.price || ''),
              features: Array.isArray(t.features) ? t.features.slice(0, 5).map(String) : [],
            }))
          : [],
      };
    } catch (error) {
      logger.warn('⚠️ AI extraction failed', {
        url,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return {};
    }
  }

  // ── App Store Metadata Extraction (T008) ──────────────────────────────

  private static async extractAppStoreMetadata(
    rawContent: string,
    url: string,
  ): Promise<AppStoreMetadata | null> {
    const truncated = rawContent.substring(0, MAX_AI_INPUT_CHARS);

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'App Store Metadata Extraction',
        taskDescription: 'Extract Apple App Store listing metadata',
        systemPrompt: `You are an App Store metadata extractor. Extract structured data from Apple App Store page text.
Return ONLY valid JSON. Ensure all string values are properly JSON-escaped.`,
        userPrompt: `Extract App Store metadata from this page (${url}):

---
${truncated}
---

Return JSON:
{
  "appId": "App Store ID or bundle ID",
  "appName": "App display name",
  "developer": "Developer/company name",
  "rating": 4.5,
  "reviewCount": 12345,
  "category": "Health & Fitness",
  "description": "App description (max 500 chars)",
  "topReviews": ["Review excerpt 1", "Review excerpt 2"],
  "lastUpdated": "2024-01-15 or null"
}`,
        forceModel: 'gemini-flash',
        priority: 'speed',
        temperature: 0.1,
        jsonMode: true,
        maxTokens: 600,
      });

      const parsed = JSON.parse(response.content);
      if (!parsed.appName) return null;

      return {
        appId: String(parsed.appId || ''),
        appName: String(parsed.appName),
        developer: String(parsed.developer || ''),
        rating: Number(parsed.rating) || 0,
        reviewCount: Number(parsed.reviewCount) || 0,
        category: String(parsed.category || ''),
        description: String(parsed.description || '').substring(0, 500),
        topReviews: Array.isArray(parsed.topReviews) ? parsed.topReviews.slice(0, 5).map(String) : [],
        lastUpdated: parsed.lastUpdated || null,
      };
    } catch (error) {
      logger.warn('⚠️ App Store extraction failed', { url, error: error instanceof Error ? error.message : 'Unknown' });
      return null;
    }
  }

  // ── Play Store Metadata Extraction (T009) ─────────────────────────────

  private static async extractPlayStoreMetadata(
    rawContent: string,
    url: string,
  ): Promise<PlayStoreMetadata | null> {
    const truncated = rawContent.substring(0, MAX_AI_INPUT_CHARS);

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'Play Store Metadata Extraction',
        taskDescription: 'Extract Google Play Store listing metadata',
        systemPrompt: `You are a Play Store metadata extractor. Extract structured data from Google Play page text.
Return ONLY valid JSON. Ensure all string values are properly JSON-escaped.`,
        userPrompt: `Extract Play Store metadata from this page (${url}):

---
${truncated}
---

Return JSON:
{
  "packageId": "com.example.app",
  "appName": "App display name",
  "developer": "Developer name",
  "rating": 4.2,
  "installCount": "1M+",
  "category": "Health & Fitness",
  "description": "App description (max 500 chars)",
  "topReviews": ["Review excerpt 1", "Review excerpt 2"],
  "lastUpdated": "2024-01-15 or null"
}`,
        forceModel: 'gemini-flash',
        priority: 'speed',
        temperature: 0.1,
        jsonMode: true,
        maxTokens: 600,
      });

      const parsed = JSON.parse(response.content);
      if (!parsed.appName) return null;

      return {
        packageId: String(parsed.packageId || ''),
        appName: String(parsed.appName),
        developer: String(parsed.developer || ''),
        rating: Number(parsed.rating) || 0,
        installCount: String(parsed.installCount || ''),
        category: String(parsed.category || ''),
        description: String(parsed.description || '').substring(0, 500),
        topReviews: Array.isArray(parsed.topReviews) ? parsed.topReviews.slice(0, 5).map(String) : [],
        lastUpdated: parsed.lastUpdated || null,
      };
    } catch (error) {
      logger.warn('⚠️ Play Store extraction failed', { url, error: error instanceof Error ? error.message : 'Unknown' });
      return null;
    }
  }

  // ── Site Structure Extraction ────────────────────────────────────────

  /**
   * Extract site structure (pages, navigation, sections) from page content.
   * Used to inform wireframe generation when a URL is provided.
   * Fast supplementary call — returns null on any error.
   */
  static async extractSiteStructure(
    pageContent: string,
    url: string,
  ): Promise<SiteStructure | null> {
    const truncated = pageContent.substring(0, MAX_AI_INPUT_CHARS);

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'Site Structure Extraction',
        taskDescription: 'Extract page structure, navigation, and sections from webpage text',
        systemPrompt: `You are a website structure analyzer. Extract the site's navigation, pages, and content sections from the page text.
Return ONLY valid JSON. Ensure all string values are properly JSON-escaped.`,
        userPrompt: `Analyze the structure of this webpage (${url}):

---
${truncated}
---

Return JSON:
{
  "pages": ["Home", "About", "Pricing", ...],
  "navigationItems": ["Features", "Pricing", "Blog", "Sign Up", ...],
  "sections": [
    {
      "name": "Hero",
      "type": "hero",
      "hasImage": true,
      "contentSummary": "Main headline and CTA"
    }
  ],
  "platformType": "web_app"
}

Rules:
- "pages": page names detected from navigation links and internal URLs
- "navigationItems": menu items found in header/footer navigation
- "sections": visible content sections on the page. Use types: hero, features, pricing, testimonials, footer, form, about, stats, cta, faq, team, gallery, partners, blog, contact
- "platformType": one of web_app, dashboard, mobile_app, landing_page, e_commerce, documentation, blog, portfolio
- Keep contentSummary under 80 chars per section
- Max 15 sections, max 20 pages`,
        forceModel: 'gemini-flash',
        priority: 'speed',
        temperature: 0.1,
        jsonMode: true,
        maxTokens: 700,
      });

      const parsed = JSON.parse(response.content);

      const siteStructure: SiteStructure = {
        pages: Array.isArray(parsed.pages) ? parsed.pages.slice(0, 20).map(String) : [],
        navigationItems: Array.isArray(parsed.navigationItems) ? parsed.navigationItems.slice(0, 30).map(String) : [],
        sections: Array.isArray(parsed.sections)
          ? parsed.sections.slice(0, 15).map((s: any) => ({
              name: String(s.name || ''),
              type: String(s.type || 'unknown'),
              hasImage: Boolean(s.hasImage),
              contentSummary: String(s.contentSummary || '').substring(0, 300),
            }))
          : [],
        platformType: String(parsed.platformType || 'website'),
      };

      logger.info('Site structure extracted', {
        url,
        pages: siteStructure.pages.length,
        sections: siteStructure.sections.length,
        platformType: siteStructure.platformType,
      });

      return siteStructure;
    } catch (error) {
      logger.warn('Site structure extraction failed', {
        url,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return null;
    }
  }

  // ── Product Name Resolution via Web Search (T010) ─────────────────────

  /**
   * When no URL is provided, try to identify a product name from the prompt
   * and find its official URL via web search.
   */
  private static async resolveProductFromName(
    prompt: string,
  ): Promise<{ name: string; url: string } | null> {
    try {
      // Step 1: Ask AI to extract a product name from the prompt
      const nameResponse = await UnifiedAIService.complete({
        taskTitle: 'Product Name Detection',
        taskDescription: 'Detect if prompt references an existing product by name',
        systemPrompt: `You detect existing product/app/service names in user prompts.
Return ONLY valid JSON. Ensure all string values are properly JSON-escaped.`,
        userPrompt: `Does this prompt reference an existing product, app, or service that already exists in the market?

"${prompt.substring(0, 500)}"

Return JSON:
{
  "hasExistingProduct": true/false,
  "productName": "Name of the product" or null,
  "searchQuery": "Search query to find the product's official website" or null
}

Rules:
- Only return true if the prompt clearly references a SPECIFIC existing product (e.g., "Notion", "Slack", "Duolingo")
- Generic descriptions like "a fitness app" are NOT existing products
- If the user says "my app" or "our product" without a specific name, return false`,
        forceModel: 'gemini-flash',
        priority: 'speed',
        temperature: 0.1,
        jsonMode: true,
        maxTokens: 200,
      });

      const nameResult = JSON.parse(nameResponse.content);
      if (!nameResult.hasExistingProduct || !nameResult.searchQuery) return null;

      // Step 2: Search for the product's official website
      const searchResults = await SearXNGService.search(nameResult.searchQuery, { num: 3 });
      const firstResult = searchResults.organic?.[0];
      if (!firstResult?.link) return null;

      logger.info('🔍 Resolved product from name', {
        productName: nameResult.productName,
        url: firstResult.link,
      });

      return {
        name: nameResult.productName,
        url: firstResult.link,
      };
    } catch (error) {
      logger.warn('⚠️ Product name resolution failed', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return null;
    }
  }

  // ── Primary URL Classification for Multiple URLs (T025) ───────────────

  /**
   * When multiple URLs are in a prompt, use AI to identify the primary product URL.
   */
  private static async classifyPrimaryUrl(
    prompt: string,
    urls: string[],
  ): Promise<string> {
    if (urls.length <= 1) return urls[0];

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'Primary URL Classification',
        taskDescription: 'Identify which URL is the main product to analyze',
        systemPrompt: `You identify the primary product URL from a list. Return ONLY valid JSON.`,
        userPrompt: `The user sent this message with multiple URLs:
"${prompt.substring(0, 500)}"

URLs found: ${urls.map((u, i) => `${i}: ${u}`).join('\n')}

Which URL is the PRIMARY product the user wants to analyze? Return JSON:
{ "primaryIndex": 0 }`,
        forceModel: 'gemini-flash',
        priority: 'speed',
        temperature: 0.0,
        jsonMode: true,
        maxTokens: 50,
      });

      const parsed = JSON.parse(response.content);
      const idx = Number(parsed.primaryIndex);
      return urls[idx] ?? urls[0];
    } catch {
      return urls[0]; // Default to first URL
    }
  }

  // ── Multi-Source Web Search Enrichment (T021) ─────────────────────────

  /**
   * Enrich a product profile with data from web search (reviews, competitors, pricing).
   */
  static async enrichWithWebSearch(profile: ProductProfile): Promise<ProductProfile> {
    if (!profile.name) return profile;

    try {
      const queries = [
        `${profile.name} reviews ratings user feedback`,
        `${profile.name} competitors alternatives vs`,
      ];
      if (!profile.pricingTiers.length) {
        queries.push(`${profile.name} pricing plans cost`);
      }

      const results = await SearXNGService.batchSearch(queries, { num: 3 });

      for (const [query, response] of results.entries()) {
        const organicResults = response.organic || [];
        if (organicResults.length === 0) continue;

        const snippets = organicResults
          .map(r => r.snippet || '')
          .filter(Boolean)
          .join(' ');

        const sourceUrl = organicResults[0]?.link || query;
        const isReviewQuery = query.includes('reviews');
        const isCompetitorQuery = query.includes('competitors');

        profile.sources.push({
          type: isReviewQuery ? 'review_site' : 'web_search',
          url: sourceUrl,
          extractedAt: new Date().toISOString(),
          dataQuality: organicResults.length >= 2 ? 'moderate' : 'weak',
          summary: isReviewQuery
            ? `Review data for ${profile.name}`
            : isCompetitorQuery
              ? `Competitor data for ${profile.name}`
              : `Pricing data for ${profile.name}`,
        });

        // Extract review themes from search snippets
        if (isReviewQuery && !profile.reviews) {
          profile.reviews = {
            averageRating: null,
            totalReviews: null,
            topPositive: [],
            topNegative: [],
            source: 'web_search',
          };
          // Simple heuristic: look for common review patterns in snippets
          const positiveKeywords = ['love', 'great', 'excellent', 'amazing', 'best', 'helpful'];
          const negativeKeywords = ['slow', 'buggy', 'expensive', 'missing', 'frustrating', 'poor'];
          for (const kw of positiveKeywords) {
            if (snippets.toLowerCase().includes(kw) && profile.reviews.topPositive.length < 3) {
              profile.reviews.topPositive.push(`Users mention "${kw}" in reviews`);
            }
          }
          for (const kw of negativeKeywords) {
            if (snippets.toLowerCase().includes(kw) && profile.reviews.topNegative.length < 3) {
              profile.reviews.topNegative.push(`Users mention "${kw}" as concern`);
            }
          }
        }
      }

      // Update confidence based on source count
      const sourceCount = profile.sources.length;
      if (sourceCount >= 3) profile.confidence = Math.min(profile.confidence + 0.2, 1.0);
      else if (sourceCount >= 2) profile.confidence = Math.min(profile.confidence + 0.1, 1.0);

      logger.info('🔍 Product profile enriched via web search', {
        productName: profile.name,
        sourcesAdded: results.size,
        totalSources: profile.sources.length,
        confidence: profile.confidence.toFixed(2),
      });

      return profile;
    } catch (error) {
      logger.warn('⚠️ Web search enrichment failed', {
        productName: profile.name,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return profile; // Return un-enriched profile
    }
  }

  // ── Main Orchestrator (T011) ──────────────────────────────────────────

  /**
   * Main extraction pipeline. Detects URLs, fetches content, extracts data,
   * enriches via web search. Returns null if no product detected.
   *
   * Total timeout: 15 seconds.
   */
  static async extractProductProfile(
    prompt: string,
    urls: string[],
  ): Promise<ProductProfile | null> {
    const startTime = Date.now();

    const extraction = async (): Promise<ProductProfile | null> => {
      try {
        let primaryUrl: string | null = null;
        let urlType: UrlType = 'website';
        let rawContent: string | null = null;
        let structuredData: Partial<ProductProfile> = {};

        // ── Step 1: Determine primary URL ──
        if (urls.length > 0) {
          primaryUrl = urls.length > 1
            ? await ProductExtractionService.classifyPrimaryUrl(prompt, urls)
            : urls[0];
          urlType = ProductExtractionService.detectUrlType(primaryUrl);

          if (urlType === 'other') {
            logger.info('🔍 Skipping non-HTTP URL', { url: primaryUrl });
            return null;
          }

          // ── Step 2: Fetch page content ──
          rawContent = await ProductExtractionService.fetchPageContent(primaryUrl);
          if (!rawContent) {
            // Fallback: try web search for the domain
            logger.info('🔍 URL fetch failed, falling back to web search', { url: primaryUrl });
            try {
              const domain = new URL(primaryUrl).hostname;
              const searchResult = await SearXNGService.search(`${domain} product`, { num: 3 });
              const snippets = (searchResult.organic || []).map(r => r.snippet || '').join(' ');
              if (snippets.length > 50) {
                rawContent = snippets;
              }
            } catch { /* ignore fallback failure */ }
          }

          if (!rawContent) {
            logger.warn('⚠️ No content extracted from URL', { url: primaryUrl });
            return null;
          }

          // ── Step 3: Extract structured data ──
          structuredData = await ProductExtractionService.extractStructuredData(rawContent, primaryUrl, urlType);

          // Non-product page check
          if (!structuredData.name && !structuredData.features?.length) {
            logger.info('🔍 URL does not appear to be a product page', { url: primaryUrl });
            return null;
          }

          // Extract store metadata if applicable
          if (urlType === 'app_store') {
            structuredData.appStoreData = await ProductExtractionService.extractAppStoreMetadata(rawContent, primaryUrl);
            if (structuredData.appStoreData && !structuredData.name) {
              structuredData.name = structuredData.appStoreData.appName;
            }
          } else if (urlType === 'play_store') {
            structuredData.playStoreData = await ProductExtractionService.extractPlayStoreMetadata(rawContent, primaryUrl);
            if (structuredData.playStoreData && !structuredData.name) {
              structuredData.name = structuredData.playStoreData.appName;
            }
          }
          // ── Step 3b: Extract site structure (for wireframe context) ──
          try {
            structuredData.siteStructure = await ProductExtractionService.extractSiteStructure(rawContent!, primaryUrl);
          } catch {
            structuredData.siteStructure = null;
          }
        } else {
          // ── No URL: Try to resolve product from name ──
          const resolved = await ProductExtractionService.resolveProductFromName(prompt);
          if (!resolved) return null;

          primaryUrl = resolved.url;
          urlType = ProductExtractionService.detectUrlType(primaryUrl);
          rawContent = await ProductExtractionService.fetchPageContent(primaryUrl);

          if (rawContent) {
            structuredData = await ProductExtractionService.extractStructuredData(rawContent, primaryUrl, urlType);
            try {
              structuredData.siteStructure = await ProductExtractionService.extractSiteStructure(rawContent, primaryUrl);
            } catch {
              structuredData.siteStructure = null;
            }
          }
          if (!structuredData.name) {
            structuredData.name = resolved.name;
          }
        }

        if (!structuredData.name) return null;

        // Extract target country from TLD
        let targetCountry: string | null = null;
        let targetMarket: string | null = null;
        if (primaryUrl) {
          try {
            const hostname = new URL(primaryUrl).hostname;
            const tld = hostname.split('.').pop() || '';
            targetCountry = getTldCountry(tld);
            if (targetCountry) {
              targetMarket = targetCountry; // Simple: use country name as market
            }
          } catch {
            // Invalid URL — skip TLD extraction
          }
        }

        // ── Step 4: Build ProductProfile ──
        let domain: string | null = null;
        if (primaryUrl) {
          try { domain = new URL(primaryUrl).hostname; } catch { /* ignore */ }
        }

        const profile: ProductProfile = {
          name: structuredData.name!,
          description: structuredData.description || '',
          url: primaryUrl,
          domain,
          category: structuredData.category || null,
          features: structuredData.features || [],
          pricingTiers: structuredData.pricingTiers || [],
          appStoreData: structuredData.appStoreData || null,
          playStoreData: structuredData.playStoreData || null,
          reviews: null,
          sources: [{
            type: urlType === 'other' ? 'website' : urlType,
            url: primaryUrl || '',
            extractedAt: new Date().toISOString(),
            dataQuality: rawContent && rawContent.length > 1000 ? 'strong' : 'moderate',
            summary: `Primary extraction from ${urlType}`,
          }],
          extractedAt: new Date().toISOString(),
          confidence: rawContent && rawContent.length > 1000 ? 0.7 : 0.4,
          targetCountry,
          targetMarket,
          siteStructure: structuredData.siteStructure || null,
        };

        // ── Step 5: Enrich with web search (T022) ──
        const enriched = await ProductExtractionService.enrichWithWebSearch(profile);

        // ── Step 6: Validate with Zod ──
        const validated = productProfileSchema.safeParse(enriched);
        if (!validated.success) {
          logger.warn('⚠️ ProductProfile validation failed', {
            errors: validated.error.issues.slice(0, 3),
            productName: enriched.name,
          });
          // Return the profile anyway — validation issues are non-fatal
        }

        const duration = Date.now() - startTime;
        logger.info('✅ Product profile extracted', {
          productName: enriched.name,
          url: primaryUrl,
          urlType,
          features: enriched.features.length,
          sources: enriched.sources.length,
          confidence: enriched.confidence.toFixed(2),
          duration: `${duration}ms`,
        });

        return enriched;
      } catch (error) {
        const duration = Date.now() - startTime;
        logger.error('❌ Product extraction failed', {
          error: error instanceof Error ? error.message : 'Unknown',
          duration: `${duration}ms`,
        });
        return null;
      }
    };

    // ── Enforce 15-second total timeout ──
    const timeoutPromise = new Promise<null>((resolve) => {
      setTimeout(() => {
        logger.warn('⚠️ Product extraction timed out after 15s');
        resolve(null);
      }, EXTRACTION_TIMEOUT_MS);
    });

    return Promise.race([extraction(), timeoutPromise]);
  }

  // ── Serialization for Prompt Injection (T012 + T023) ──────────────────

  /**
   * Convert a ProductProfile to plain text for injection into AI prompts.
   * Omits null/empty fields. Capped at ~2000 tokens (~6000 chars).
   */
  static serializeProductProfile(profile: ProductProfile): string {
    const lines: string[] = [];

    lines.push(`PRODUCT: ${profile.name}`);
    if (profile.url) lines.push(`URL: ${profile.url}`);
    if (profile.category) lines.push(`Category: ${profile.category}`);
    if (profile.targetCountry) lines.push(`Target Country: ${profile.targetCountry}`);
    if (profile.targetMarket) lines.push(`Target Market: ${profile.targetMarket}`);
    if (profile.description) lines.push(`Description: ${profile.description}`);

    if (profile.features.length > 0) {
      lines.push(`\nFEATURES:`);
      for (const f of profile.features) {
        lines.push(`- ${f}`);
      }
    }

    if (profile.pricingTiers.length > 0) {
      lines.push(`\nPRICING:`);
      for (const t of profile.pricingTiers) {
        const feats = t.features.length > 0 ? ` (${t.features.join(', ')})` : '';
        lines.push(`- ${t.name}: ${t.price}${feats}`);
      }
    }

    if (profile.appStoreData) {
      const d = profile.appStoreData;
      lines.push(`\nAPP STORE:`);
      lines.push(`- Rating: ${d.rating}/5 (${d.reviewCount} reviews)`);
      lines.push(`- Category: ${d.category}`);
      lines.push(`- Developer: ${d.developer}`);
      if (d.topReviews.length > 0) {
        lines.push(`- Sample reviews:`);
        for (const r of d.topReviews.slice(0, 3)) {
          lines.push(`  "${r}"`);
        }
      }
    }

    if (profile.playStoreData) {
      const d = profile.playStoreData;
      lines.push(`\nPLAY STORE:`);
      lines.push(`- Rating: ${d.rating}/5 | Installs: ${d.installCount}`);
      lines.push(`- Category: ${d.category}`);
      lines.push(`- Developer: ${d.developer}`);
      if (d.topReviews.length > 0) {
        lines.push(`- Sample reviews:`);
        for (const r of d.topReviews.slice(0, 3)) {
          lines.push(`  "${r}"`);
        }
      }
    }

    if (profile.reviews) {
      const r = profile.reviews;
      lines.push(`\nUSER FEEDBACK (from ${r.source}):`);
      if (r.averageRating) lines.push(`- Average rating: ${r.averageRating}/5`);
      if (r.topPositive.length > 0) {
        lines.push(`- Positive themes: ${r.topPositive.join('; ')}`);
      }
      if (r.topNegative.length > 0) {
        lines.push(`- Negative themes: ${r.topNegative.join('; ')}`);
      }
    }

    if (profile.siteStructure) {
      const ss = profile.siteStructure;
      lines.push(`\nSITE STRUCTURE (${ss.platformType}):`);
      if (ss.pages.length > 0) {
        lines.push(`- Pages: ${ss.pages.join(', ')}`);
      }
      if (ss.navigationItems.length > 0) {
        lines.push(`- Navigation: ${ss.navigationItems.join(', ')}`);
      }
      if (ss.sections.length > 0) {
        lines.push(`- Sections:`);
        for (const s of ss.sections) {
          const img = s.hasImage ? ' [has image]' : '';
          lines.push(`  - ${s.name} (${s.type})${img}: ${s.contentSummary}`);
        }
      }
    }

    // Data sources section (T023)
    if (profile.sources.length > 0) {
      lines.push(`\nDATA SOURCES: ${profile.sources.length} sources | Confidence: ${(profile.confidence * 100).toFixed(0)}%`);
      for (const s of profile.sources) {
        lines.push(`- [${s.dataQuality.toUpperCase()}] ${s.type}: ${s.summary}`);
      }
    }

    const result = lines.join('\n');
    return result.substring(0, MAX_SERIALIZED_CHARS);
  }
}
