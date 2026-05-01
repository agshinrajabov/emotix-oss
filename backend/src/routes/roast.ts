import { Router, Request, Response } from 'express';
import { logger } from '../config/logger';
import { RoastRequestSchema } from '../schemas/roast.schemas';
import { isBlockedDomain, getBlockedMessage } from '../config/roast-blocklist';
import {
  roastUrl,
  getGlobalCount,
  urlHash,
  hashIp,
  checkRateLimit,
} from '../services/RoastService';

const router = Router();

// In-memory cache for stats (60s)
let statsCache: { totalRoasts: number; cachedAt: number } | null = null;
const STATS_CACHE_TTL = 60000;

// --- POST /api/roast ---
router.post('/', async (req: Request, res: Response) => {
  try {
    // 1. Validate input
    const parsed = RoastRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.errors[0]?.message || 'Invalid URL. Please enter a valid website address starting with http:// or https://',
      });
    }

    const { url } = parsed.data;

    // 2. Check blocklist
    let hostname: string;
    try {
      hostname = new URL(url).hostname;
      if (isBlockedDomain(hostname)) {
        return res.status(422).json({
          success: false,
          error: getBlockedMessage(hostname),
        });
      }
    } catch {
      return res.status(400).json({ success: false, error: 'Invalid URL format.' });
    }

    // 3. Check cache FIRST (free, doesn't consume rate limit)
    const hash = urlHash(url);
    const { redis: redisClient } = await import('../config/redis');
    const cachedRaw = await redisClient.get(`roast:${hash}`);

    if (cachedRaw) {
      const result = JSON.parse(cachedRaw);
      const backendUrl = process.env.BACKEND_URL || 'https://api.emotix.co';

      return res.json({
        success: true,
        data: {
          id: result.id,
          url: result.url,
          screenshotUrl: result.screenshotPath ? `${backendUrl}${result.screenshotPath}` : null,
          lighthouse: result.lighthouse,
          roast: result.roast,
          cached: true,
          shareUrl: `${backendUrl}/api/roast/${result.id}/share`,
          createdAt: result.createdAt,
        },
      });
    }

    // 4. Cache miss — check rate limit before doing expensive work
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '0.0.0.0';
    const ipHashed = hashIp(ip);
    const rateCheck = await checkRateLimit(ipHashed);

    if (!rateCheck.allowed) {
      return res.status(429).json({
        success: false,
        error: "You've used your 3 free roasts today. Come back tomorrow!",
        retryAfter: rateCheck.retryAfter,
        upsellUrl: 'https://app.emotix.co/signup?utm_source=roast_tool&utm_medium=rate_limit',
      });
    }

    // 5. Process roast (cache miss, rate limit OK)
    const { result, cached } = await roastUrl(url, ip);

    const backendUrl = process.env.BACKEND_URL || 'https://api.emotix.co';

    return res.json({
      success: true,
      data: {
        id: result.id,
        url: result.url,
        screenshotUrl: result.screenshotPath ? `${backendUrl}${result.screenshotPath}` : null,
        lighthouse: result.lighthouse,
        roast: result.roast,
        cached,
        shareUrl: `${backendUrl}/api/roast/${result.id}/share`,
        createdAt: result.createdAt,
      },
    });
  } catch (error: any) {
    if (error.message === 'CONCURRENCY_LIMIT') {
      return res.status(503).json({
        success: false,
        error: 'Our roast oven is full! Please try again in 30 seconds.',
      });
    }
    logger.error('Roast endpoint error', { error: error.message, stack: error.stack });
    return res.status(500).json({
      success: false,
      error: 'Something went wrong while roasting. Please try again.',
    });
  }
});

// --- GET /api/roast/stats --- (BEFORE /:hash to avoid route conflict)
router.get('/stats', async (_req: Request, res: Response) => {
  try {
    if (statsCache && Date.now() - statsCache.cachedAt < STATS_CACHE_TTL) {
      return res.json({ success: true, data: { totalRoasts: statsCache.totalRoasts } });
    }
    const totalRoasts = await getGlobalCount();
    statsCache = { totalRoasts, cachedAt: Date.now() };
    return res.json({ success: true, data: { totalRoasts } });
  } catch {
    return res.json({ success: true, data: { totalRoasts: 0 } });
  }
});

// --- GET /api/roast/:hash ---
router.get('/:hash', async (req: Request, res: Response) => {
  try {
    const { hash } = req.params;
    const { redis: redisClient } = await import('../config/redis');
    const cached = await redisClient.get(`roast:${hash}`);

    if (!cached) {
      return res.status(404).json({
        success: false,
        error: "This roast has expired or doesn't exist. Try roasting again!",
      });
    }

    const result = JSON.parse(cached);
    const backendUrl = process.env.BACKEND_URL || 'https://api.emotix.co';

    return res.json({
      success: true,
      data: {
        id: result.id,
        url: result.url,
        screenshotUrl: result.screenshotPath ? `${backendUrl}${result.screenshotPath}` : null,
        lighthouse: result.lighthouse,
        roast: result.roast,
        cached: true,
        shareUrl: `${backendUrl}/api/roast/${result.id}/share`,
        createdAt: result.createdAt,
      },
    });
  } catch (error) {
    logger.error('Get roast error', { error });
    return res.status(500).json({ success: false, error: 'Failed to retrieve roast.' });
  }
});

// --- GET /api/roast/:hash/og.png ---
router.get('/:hash/og.png', async (req: Request, res: Response) => {
  try {
    const { hash } = req.params;
    const { redis: redisClient } = await import('../config/redis');
    const cached = await redisClient.get(`roast:${hash}`);

    if (!cached) {
      return res.status(404).send('Roast not found');
    }

    const result = JSON.parse(cached);

    // Try to load from disk first
    const path = await import('path');
    const fs = await import('fs/promises');
    const ogPath = path.join(__dirname, '../../uploads/roast', `${hash}_og.png`);

    try {
      const existing = await fs.readFile(ogPath);
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(existing);
    } catch {
      // Not on disk yet, generate below
    }

    try {
      const { generateOGImage } = await import('../services/RoastOGService');
      const buffer = await generateOGImage(result);

      // Ensure directory exists before writing
      const dir = path.join(__dirname, '../../uploads/roast');
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(ogPath, buffer);

      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(buffer);
    } catch (ogError) {
      logger.error('OG image generation failed', { hash, error: ogError });
      return res.status(500).send('Failed to generate image');
    }
  } catch (error) {
    logger.error('OG image endpoint error', { error });
    return res.status(500).send('Error');
  }
});

// --- GET /api/roast/:hash/share ---
router.get('/:hash/share', async (req: Request, res: Response) => {
  try {
    const { hash } = req.params;
    const { redis: redisClient } = await import('../config/redis');
    const cached = await redisClient.get(`roast:${hash}`);

    if (!cached) {
      return res.redirect('https://emotix.co/roast');
    }

    const result = JSON.parse(cached);
    const backendUrl = process.env.BACKEND_URL || 'https://api.emotix.co';
    const landingUrl = process.env.LANDING_PAGE_URL || 'https://emotix.co';

    const hostname = new URL(result.url).hostname;
    const title = `Roast Score: ${result.roast.overallScore}/100 — ${hostname}`;
    const description = result.roast.verdict;
    const ogImage = `${backendUrl}/api/roast/${hash}/og.png`;
    const canonicalUrl = `${landingUrl}/roast?id=${hash}`;

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:image" content="${ogImage}" />
  <meta property="og:url" content="${canonicalUrl}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Roast My Startup by Emotix" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${ogImage}" />
  <meta http-equiv="refresh" content="0;url=${canonicalUrl}" />
</head>
<body>
  <p>Redirecting to <a href="${canonicalUrl}">your roast results</a>...</p>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  } catch (error) {
    logger.error('Share endpoint error', { error });
    return res.redirect('https://emotix.co/roast');
  }
});

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export default router;
