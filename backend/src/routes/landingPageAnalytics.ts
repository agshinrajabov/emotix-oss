import { Router, Request, Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/auth';
import { landingPageAnalyticsService } from '../services/LandingPageAnalyticsService';
import { AppDataSource } from '../config/database';
import { ProjectDeployment } from '../models/ProjectDeployment';
import { Project } from '../models/Project';
import { logger } from '../config/logger';
import rateLimit from 'express-rate-limit';

const router = Router();

// Rate limiter for public beacon endpoint: 100 req/IP/min
const beaconLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: '',
  handler: (_req, res) => res.status(204).send(),
});

/**
 * POST /api/lp-analytics/event
 * Public endpoint — no auth required.
 * Accepts tracking events from deployed landing pages.
 * Returns 204 No Content on success or silent failure.
 */
router.post('/event', beaconLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    // sendBeacon sends as text/plain, parse manually
    let payload: any;
    if (typeof req.body === 'string') {
      payload = JSON.parse(req.body);
    } else {
      payload = req.body;
    }

    if (!payload?.deploymentId || !payload?.type) {
      res.status(204).send();
      return;
    }

    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    await landingPageAnalyticsService.ingestEvent(payload, ip, userAgent);
  } catch (error) {
    // Silently drop errors — tracking should never fail visibly
    logger.debug('Analytics event ingestion error', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }

  res.status(204).send();
});

// All routes below require authentication
router.use(authenticate);

/**
 * GET /api/lp-analytics/deployments/:deploymentId/summary
 * Get analytics summary for a specific deployment.
 */
router.get('/deployments/:deploymentId/summary', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { deploymentId } = req.params;
    const userId = req.userId!;
    const period = (req.query.period as string) || '7d';

    if (!['7d', '30d', '90d', 'all'].includes(period)) {
      res.status(400).json({ error: 'Invalid period. Must be 7d, 30d, 90d, or all.' });
      return;
    }

    // Verify user owns the deployment's project
    const deployment = await AppDataSource.getRepository(ProjectDeployment).findOne({
      where: { id: deploymentId },
      relations: ['project'],
    });

    if (!deployment) {
      res.status(404).json({ error: 'Deployment not found' });
      return;
    }

    const project = await AppDataSource.getRepository(Project).findOne({
      where: { id: deployment.projectId },
      relations: ['workspace'],
    });

    if (!project || (project.workspace as any)?.ownerId !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const summary = await landingPageAnalyticsService.getSummary(deploymentId, period);
    res.json(summary);
  } catch (error) {
    logger.error('Failed to fetch deployment analytics summary', {
      deploymentId: req.params.deploymentId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
});

/**
 * GET /api/lp-analytics/user/digest
 * Get aggregated analytics digest across all user's deployments.
 */
router.get('/user/digest', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId!;
    const period = (req.query.period as string) || '7d';

    if (!['7d', '30d'].includes(period)) {
      res.status(400).json({ error: 'Invalid period. Must be 7d or 30d.' });
      return;
    }

    const digest = await landingPageAnalyticsService.getUserDigest(userId, period);
    res.json(digest);
  } catch (error) {
    logger.error('Failed to fetch user analytics digest', {
      userId: req.userId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch analytics digest' });
  }
});

export default router;
