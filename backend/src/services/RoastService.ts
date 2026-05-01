import { createHash } from 'crypto';
import path from 'path';
import fs from 'fs/promises';
import { chromium, Browser, Page } from 'playwright';
import { logger } from '../config/logger';
import { redis } from '../config/redis';
import { GeminiClient } from '../framework/aiOrchestra/clients/GeminiClient';
import {
  PageData,
  LighthouseScores,
  RoastResult,
  RoastAIOutput,
  RoastAIOutputSchema,
  CATEGORY_WEIGHTS,
  RoastCategoryName,
} from '../schemas/roast.schemas';

const UPLOADS_DIR = path.join(__dirname, '../../uploads/roast');
const CACHE_TTL = 86400; // 24 hours
const MAX_CONCURRENT = 2;
const SCRAPE_TIMEOUT = 10000; // 10s
const LIGHTHOUSE_TIMEOUT = 30000; // 30s

let activeScrapes = 0;

// --- URL Normalization ---

export function normalizeUrl(rawUrl: string): string {
  const url = new URL(rawUrl);
  let hostname = url.hostname.toLowerCase().replace(/^www\./, '');
  return `${url.protocol}//${hostname}${url.pathname.replace(/\/+$/, '')}`;
}

export function urlHash(rawUrl: string): string {
  const normalized = normalizeUrl(rawUrl);
  return createHash('sha256').update(normalized).digest('hex').slice(0, 16);
}

// --- Self-roast Easter Egg ---

function isSelfRoast(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^www\./, '');
  return h === 'emotix.co' || h === 'app.emotix.co';
}

function getSelfRoast(url: string, hash: string): RoastResult {
  return {
    id: hash,
    url,
    normalizedUrl: normalizeUrl(url),
    screenshotPath: '',
    lighthouse: { performance: 85, seo: 90, accessibility: 78, bestPractices: 82 },
    pageData: {
      title: 'Emotix', metaDescription: 'AI strategy partner', ogTags: {},
      h1: ['From Idea to Validated Product Brief'], h2: [], ctaButtons: ['Start Building'],
      imageCount: 3, hasPricingPage: true, hasMobileViewport: true,
      techStack: ['Next.js'], wordCount: 500, loadTimeMs: 1200,
    },
    roast: {
      overallScore: 42,
      verdict: "We're brave enough to roast ourselves. That's either confidence or delusion.",
      categories: [
        { name: 'clarity', score: 6, weight: 25, comment: "At least we know what we do. Whether anyone else does is debatable." },
        { name: 'trust', score: 3, weight: 20, comment: "261 users and counting. We put the 'early' in early-stage." },
        { name: 'cta', score: 5, weight: 20, comment: "'Start Building' — vague enough to mean anything. Classic us." },
        { name: 'design', score: 7, weight: 15, comment: "Honestly not bad. The constitution paid off." },
        { name: 'mobile', score: 6, weight: 10, comment: "Works on mobile. Barely." },
        { name: 'pricing', score: 2, weight: 10, comment: "Credits? Subscriptions? Even we get confused sometimes." },
      ],
      topFixes: [
        "Pick one pricing model and commit to it",
        "Add real testimonials (not ones we wrote ourselves)",
        "Stop adding features and start marketing",
      ],
    },
    createdAt: new Date().toISOString(),
    roastCount: 1,
  };
}

// --- T006: Playwright Scraping ---

async function scrapeUrl(url: string, hash: string): Promise<{ pageData: PageData; screenshotPath: string }> {
  let browser: Browser | undefined;
  const startTime = Date.now();

  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    });

    const page = await browser.newPage();
    await page.setViewportSize({ width: 1280, height: 800 });

    // Visit URL
    await page.goto(url, { waitUntil: 'networkidle', timeout: SCRAPE_TIMEOUT }).catch(() => {
      logger.warn('Page did not reach networkidle, using domcontentloaded fallback', { url });
    });

    const loadTimeMs = Date.now() - startTime;

    // Screenshot
    const screenshotPath = path.join(UPLOADS_DIR, `${hash}.webp`);
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    await page.screenshot({ path: screenshotPath, type: 'png', fullPage: false });

    // Extract page data
    const pageData = await page.evaluate(() => {
      const title = document.title || '';
      const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute('content') || null;

      const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute('content');
      const ogDesc = document.querySelector('meta[property="og:description"]')?.getAttribute('content');
      const ogImage = document.querySelector('meta[property="og:image"]')?.getAttribute('content');

      const h1 = Array.from(document.querySelectorAll('h1')).map(el => el.textContent?.trim() || '').filter(Boolean);
      const h2 = Array.from(document.querySelectorAll('h2')).map(el => el.textContent?.trim() || '').filter(Boolean);

      // CTA detection: buttons and links with action-like text
      const ctaKeywords = /get started|sign up|try|start|buy|subscribe|book|join|register|contact|demo|free/i;
      const allButtons = Array.from(document.querySelectorAll('button, a[href]'));
      const ctaButtons = allButtons
        .map(el => el.textContent?.trim() || '')
        .filter(text => text.length > 0 && text.length < 50 && ctaKeywords.test(text))
        .slice(0, 10);

      const imageCount = document.querySelectorAll('img').length;
      const hasMobileViewport = !!document.querySelector('meta[name="viewport"]');

      // Tech stack detection
      const techStack: string[] = [];
      const generators = document.querySelector('meta[name="generator"]')?.getAttribute('content');
      if (generators) techStack.push(generators);
      const scripts = Array.from(document.querySelectorAll('script[src]')).map(s => s.getAttribute('src') || '');
      if (scripts.some(s => s.includes('react'))) techStack.push('React');
      if (scripts.some(s => s.includes('next'))) techStack.push('Next.js');
      if (scripts.some(s => s.includes('vue'))) techStack.push('Vue.js');
      if (scripts.some(s => s.includes('angular'))) techStack.push('Angular');
      if (scripts.some(s => s.includes('gatsby'))) techStack.push('Gatsby');
      if (scripts.some(s => s.includes('webflow'))) techStack.push('Webflow');
      if (scripts.some(s => s.includes('wordpress') || s.includes('wp-'))) techStack.push('WordPress');

      const wordCount = document.body?.innerText?.split(/\s+/).filter(Boolean).length || 0;

      return {
        title, metaDescription: metaDesc,
        ogTags: { title: ogTitle || undefined, description: ogDesc || undefined, image: ogImage || undefined },
        h1, h2, ctaButtons, imageCount, hasMobileViewport, techStack, wordCount,
      };
    });

    // Check pricing page
    let hasPricingPage = false;
    try {
      const baseUrl = new URL(url);
      const pricingUrl = `${baseUrl.origin}/pricing`;
      const pricingResponse = await page.goto(pricingUrl, { waitUntil: 'domcontentloaded', timeout: 3000 });
      hasPricingPage = pricingResponse !== null && pricingResponse.status() < 400;
    } catch {
      // No pricing page
    }

    return {
      pageData: { ...pageData, hasPricingPage, loadTimeMs },
      screenshotPath: `/uploads/roast/${hash}.webp`,
    };
  } catch (error) {
    logger.error('Scrape failed', { url, error: error instanceof Error ? error.message : String(error) });
    // Return partial data
    return {
      pageData: {
        title: '', metaDescription: null, ogTags: {},
        h1: [], h2: [], ctaButtons: [], imageCount: 0,
        hasPricingPage: false, hasMobileViewport: false,
        techStack: [], wordCount: 0, loadTimeMs: Date.now() - startTime,
      },
      screenshotPath: '',
    };
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

// --- T007: Lighthouse Audit ---

async function runLighthouse(url: string): Promise<LighthouseScores> {
  const defaultScores: LighthouseScores = { performance: 0, seo: 0, accessibility: 0, bestPractices: 0 };

  try {
    const lighthouse = (await import('lighthouse')).default;

    // Use Playwright's bundled chromium instead of chrome-launcher
    const chromiumPath = chromium.executablePath();

    const chromeLauncher = await import('chrome-launcher');
    const chrome = await chromeLauncher.launch({
      chromePath: chromiumPath,
      chromeFlags: ['--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    });

    const result = await Promise.race([
      lighthouse(url, {
        port: chrome.port,
        output: 'json',
        onlyCategories: ['performance', 'seo', 'accessibility', 'best-practices'],
      }),
      new Promise<null>((_, reject) => setTimeout(() => reject(new Error('Lighthouse timeout')), LIGHTHOUSE_TIMEOUT)),
    ]);

    await chrome.kill();

    if (!result || !result.lhr) return defaultScores;

    const cats = result.lhr.categories;
    return {
      performance: Math.round((cats.performance?.score || 0) * 100),
      seo: Math.round((cats.seo?.score || 0) * 100),
      accessibility: Math.round((cats.accessibility?.score || 0) * 100),
      bestPractices: Math.round((cats['best-practices']?.score || 0) * 100),
    };
  } catch (error) {
    logger.warn('Lighthouse audit failed, using defaults', {
      url,
      error: error instanceof Error ? error.message : String(error),
    });
    return defaultScores;
  }
}

// --- T008: Gemini Flash Roast Generation ---

async function generateRoast(pageData: PageData, lighthouse: LighthouseScores): Promise<RoastAIOutput> {
  const systemPrompt = `You are "RoastBot" — a brutally honest, witty startup landing page critic. You score websites on 6 categories and deliver entertaining but actionable feedback. Be funny but constructive. Think of yourself as a Simon Cowell for startup websites.

IMPORTANT: Ensure all string values in your response are properly JSON-escaped. No unescaped quotes, newlines, or special characters in strings.`;

  const userPrompt = `Analyze this startup landing page and roast it:

PAGE TITLE: ${pageData.title || '(none)'}
META DESCRIPTION: ${pageData.metaDescription || '(none)'}
OG TITLE: ${pageData.ogTags.title || '(none)'}

HEADINGS H1: ${pageData.h1.join(' | ') || '(none found)'}
HEADINGS H2: ${pageData.h2.join(' | ') || '(none found)'}

CTA BUTTONS FOUND: ${pageData.ctaButtons.join(', ') || '(none found)'}
IMAGE COUNT: ${pageData.imageCount}
WORD COUNT: ${pageData.wordCount}
HAS PRICING PAGE: ${pageData.hasPricingPage ? 'Yes' : 'No'}
HAS MOBILE VIEWPORT: ${pageData.hasMobileViewport ? 'Yes' : 'No'}
TECH STACK: ${pageData.techStack.join(', ') || 'Unknown'}
LOAD TIME: ${pageData.loadTimeMs}ms

LIGHTHOUSE SCORES:
- Performance: ${lighthouse.performance}/100
- SEO: ${lighthouse.seo}/100
- Accessibility: ${lighthouse.accessibility}/100
- Best Practices: ${lighthouse.bestPractices}/100

Return a JSON object with this exact structure:
{
  "categories": [
    {"name": "clarity", "score": <1-10>, "weight": 25, "comment": "<max 200 chars, witty and honest>"},
    {"name": "trust", "score": <1-10>, "weight": 20, "comment": "<max 200 chars>"},
    {"name": "cta", "score": <1-10>, "weight": 20, "comment": "<max 200 chars>"},
    {"name": "design", "score": <1-10>, "weight": 15, "comment": "<max 200 chars>"},
    {"name": "mobile", "score": <1-10>, "weight": 10, "comment": "<max 200 chars>"},
    {"name": "pricing", "score": <1-10>, "weight": 10, "comment": "<max 200 chars>"}
  ],
  "verdict": "<max 150 chars, one devastating/funny sentence summary>",
  "topFixes": ["<fix 1, max 200 chars>", "<fix 2>", "<fix 3>"]
}

SCORING GUIDE:
- clarity: Can a stranger understand the value prop in 5 seconds from the H1 and meta?
- trust: Social proof, testimonials, logos, credibility signals on the page?
- cta: Is the call-to-action obvious, compelling, and specific?
- design: Based on tech stack, word count, image usage — does it feel professional or template-y?
- mobile: Has viewport tag? Responsive signals?
- pricing: Is pricing transparent and easy to find?

Be BRUTALLY honest and FUNNY. Real examples: "Your CTA says 'Get Started' — started on what? A journey to confusion?" or "Zero testimonials. Either no one uses this or no one wants to admit it."`;

  try {
    const result = await GeminiClient.complete(systemPrompt, userPrompt, {
      model: 'gemini-2.0-flash',
      temperature: 0.8,
      maxTokens: 1500,
      jsonMode: true,
    });

    const parsed = JSON.parse(result.content);

    // Calculate weighted overall score
    let overallScore = 0;
    if (parsed.categories && Array.isArray(parsed.categories)) {
      for (const cat of parsed.categories) {
        const weight = CATEGORY_WEIGHTS[cat.name as RoastCategoryName] || 0;
        overallScore += (cat.score || 0) * weight;
      }
      overallScore = Math.round(overallScore / 10); // Scale 1-10 weights to 0-100
    }

    const output: RoastAIOutput = {
      overallScore,
      verdict: (parsed.verdict || 'No comment.').slice(0, 150),
      categories: (parsed.categories || []).map((c: any) => ({
        name: c.name,
        score: Math.max(1, Math.min(10, Math.round(c.score || 1))),
        weight: CATEGORY_WEIGHTS[c.name as RoastCategoryName] || 0,
        comment: (c.comment || '').slice(0, 200),
      })),
      topFixes: (parsed.topFixes || ['Fix your headline', 'Add social proof', 'Make pricing visible']).slice(0, 3).map((f: string) => f.slice(0, 200)),
    };

    // Validate with Zod (soft — don't crash on minor issues)
    try {
      RoastAIOutputSchema.parse(output);
    } catch (validationError) {
      logger.warn('Roast output validation had issues, using raw output', { validationError });
    }

    return output;
  } catch (error) {
    logger.error('Gemini roast generation failed', { error: error instanceof Error ? error.message : String(error) });
    // Fallback: generate score from Lighthouse data
    return {
      overallScore: Math.round((lighthouse.performance + lighthouse.seo + lighthouse.accessibility + lighthouse.bestPractices) / 4),
      verdict: "Our roast writer is taking a break — here's the raw data.",
      categories: [
        { name: 'clarity', score: 5, weight: 25, comment: 'Could not generate AI roast. Check your headline clarity manually.' },
        { name: 'trust', score: 5, weight: 20, comment: 'AI roast unavailable. Do you have testimonials and social proof?' },
        { name: 'cta', score: 5, weight: 20, comment: 'AI roast unavailable. Is your CTA obvious and compelling?' },
        { name: 'design', score: 5, weight: 15, comment: `Lighthouse performance: ${lighthouse.performance}/100.` },
        { name: 'mobile', score: 5, weight: 10, comment: `Lighthouse accessibility: ${lighthouse.accessibility}/100.` },
        { name: 'pricing', score: 5, weight: 10, comment: 'AI roast unavailable. Is your pricing page easy to find?' },
      ],
      topFixes: [
        'Our AI roast writer is currently unavailable',
        `Your Lighthouse performance score is ${lighthouse.performance}/100`,
        'Try again in a few minutes for the full roast experience',
      ],
    };
  }
}

// --- T009: Redis Caching ---

async function getCachedRoast(hash: string): Promise<RoastResult | null> {
  try {
    const cached = await redis.get(`roast:${hash}`);
    if (!cached) return null;
    const result = JSON.parse(cached) as RoastResult;
    // Increment view count
    result.roastCount = (result.roastCount || 0) + 1;
    await redis.setex(`roast:${hash}`, CACHE_TTL, JSON.stringify(result));
    return result;
  } catch (error) {
    logger.warn('Redis cache read failed', { hash, error: error instanceof Error ? error.message : String(error) });
    return null;
  }
}

async function cacheRoast(result: RoastResult): Promise<void> {
  try {
    await redis.setex(`roast:${result.id}`, CACHE_TTL, JSON.stringify(result));
  } catch (error) {
    logger.warn('Redis cache write failed', { hash: result.id, error: error instanceof Error ? error.message : String(error) });
  }
}

async function incrementGlobalCounter(): Promise<number> {
  try {
    return await redis.incr('roast:global:count');
  } catch {
    return 0;
  }
}

export async function getGlobalCount(): Promise<number> {
  try {
    const count = await redis.get('roast:global:count');
    return parseInt(count || '0', 10);
  } catch {
    return 0;
  }
}

// --- Rate Limiting (Redis-backed) ---

export async function checkRateLimit(ipHash: string): Promise<{ allowed: boolean; remaining: number; retryAfter: number }> {
  const key = `roast:ratelimit:${ipHash}`;
  try {
    const count = await redis.incr(key);
    if (count === 1) {
      // First request today — set TTL to midnight UTC
      const now = new Date();
      const midnight = new Date(now);
      midnight.setUTCDate(midnight.getUTCDate() + 1);
      midnight.setUTCHours(0, 0, 0, 0);
      const ttl = Math.ceil((midnight.getTime() - now.getTime()) / 1000);
      await redis.expire(key, ttl);
    }

    if (count > 3) {
      const ttl = await redis.ttl(key);
      return { allowed: false, remaining: 0, retryAfter: Math.max(ttl, 0) };
    }

    return { allowed: true, remaining: 3 - count, retryAfter: 0 };
  } catch (error) {
    logger.warn('Rate limit check failed, allowing request', { error });
    return { allowed: true, remaining: 3, retryAfter: 0 };
  }
}

export function hashIp(ip: string): string {
  return createHash('sha256').update(ip || 'unknown').digest('hex').slice(0, 16);
}

// --- T010: Main Orchestrator ---

export async function roastUrl(
  url: string,
  ipAddress: string
): Promise<{ result: RoastResult; cached: boolean }> {
  const hash = urlHash(url);
  const normalized = normalizeUrl(url);

  // Easter egg: self-roast
  try {
    const hostname = new URL(url).hostname;
    if (isSelfRoast(hostname)) {
      const selfRoast = getSelfRoast(url, hash);
      return { result: selfRoast, cached: false };
    }
  } catch {}

  // Check cache
  const ipHashVal = hashIp(ipAddress);
  const cached = await getCachedRoast(hash);
  if (cached) {
    logger.info('Roast cache hit', { hash, url: normalized });
    persistRoastLog(cached, ipHashVal, true).catch(() => {});
    return { result: cached, cached: true };
  }

  // Concurrency guard
  if (activeScrapes >= MAX_CONCURRENT) {
    throw new Error('CONCURRENCY_LIMIT');
  }

  activeScrapes++;
  try {
    logger.info('Starting roast', { hash, url: normalized });

    // Run scrape first, then lighthouse (sequential to avoid chromium contention)
    const scrapeResult = await scrapeUrl(url, hash);
    const lighthouseResult = await runLighthouse(url);

    // Generate AI roast
    const roast = await generateRoast(scrapeResult.pageData, lighthouseResult);

    const result: RoastResult = {
      id: hash,
      url,
      normalizedUrl: normalized,
      screenshotPath: scrapeResult.screenshotPath,
      lighthouse: lighthouseResult,
      pageData: scrapeResult.pageData,
      roast,
      createdAt: new Date().toISOString(),
      roastCount: 1,
    };

    // Cache and increment counter
    await cacheRoast(result);
    await incrementGlobalCounter();

    logger.info('Roast complete', { hash, score: roast.overallScore });
    persistRoastLog(result, ipHashVal, false).catch(() => {});
    return { result, cached: false };
  } finally {
    activeScrapes--;
  }
}

// --- T055: Persist to PostgreSQL ---

async function persistRoastLog(result: RoastResult, ipHash: string, cached: boolean): Promise<void> {
  try {
    const { AppDataSource } = await import('../config/database');
    const { RoastLog } = await import('../models/RoastLog');
    const repo = AppDataSource.getRepository(RoastLog);

    await repo.save({
      url: result.url,
      normalizedUrl: result.normalizedUrl,
      urlHash: result.id,
      ipHash,
      overallScore: result.roast.overallScore,
      verdict: result.roast.verdict,
      categories: result.roast.categories,
      topFixes: result.roast.topFixes,
      lighthouse: result.lighthouse,
      pageData: result.pageData,
      screenshotPath: result.screenshotPath,
      cached,
    });
  } catch (error) {
    logger.warn('Failed to persist roast log', { error: error instanceof Error ? error.message : String(error) });
  }
}

// --- Cleanup ---

export async function cleanupExpiredScreenshots(): Promise<number> {
  try {
    const files = await fs.readdir(UPLOADS_DIR);
    const now = Date.now();
    const maxAge = 25 * 60 * 60 * 1000; // 25 hours
    let deleted = 0;

    for (const file of files) {
      if (file === '.gitkeep') continue;
      const filePath = path.join(UPLOADS_DIR, file);
      const stats = await fs.stat(filePath);
      if (now - stats.mtimeMs > maxAge) {
        await fs.unlink(filePath);
        deleted++;
      }
    }

    if (deleted > 0) logger.info('Cleaned up expired roast screenshots', { deleted });
    return deleted;
  } catch (error) {
    logger.warn('Screenshot cleanup failed', { error: error instanceof Error ? error.message : String(error) });
    return 0;
  }
}
