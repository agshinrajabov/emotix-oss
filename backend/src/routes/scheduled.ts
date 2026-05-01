import { Router, Request, Response } from 'express';
import { reengagementService } from '../services/ReengagementService';
import { InvitationService } from '../services/InvitationService';
import { logger } from '../config/logger';

const router = Router();

/**
 * Scheduled Tasks Endpoints
 * These endpoints are designed to be called by external cron jobs
 * Protect with a secret key in production
 */

/**
 * POST /api/scheduled/reengagement
 * Trigger re-engagement emails for inactive users
 *
 * Call this daily via cron:
 * 0 10 * * * curl -X POST https://api.emotix.co/api/scheduled/reengagement -H "X-Cron-Secret: YOUR_SECRET"
 */
router.post('/reengagement', async (req: Request, res: Response) => {
  try {
    // Verify cron secret (optional but recommended for production)
    const cronSecret = req.headers['x-cron-secret'];
    const expectedSecret = process.env.CRON_SECRET;

    if (expectedSecret && cronSecret !== expectedSecret) {
      logger.warn('Unauthorized cron request attempt', {
        ip: req.ip,
        path: req.path,
      });
      return res.status(401).json({ error: 'Unauthorized' });
    }

    logger.info('📧 [CRON] Starting re-engagement email job');

    const result = await reengagementService.processInactiveUsers();

    logger.info('📧 [CRON] Re-engagement job complete', result);

    return res.json({
      success: true,
      message: 'Re-engagement emails processed',
      ...result,
    });
  } catch (error) {
    logger.error('Re-engagement cron job failed', {
      error: error instanceof Error ? error.message : 'Unknown',
    });

    return res.status(500).json({
      success: false,
      error: 'Failed to process re-engagement emails',
    });
  }
});

/**
 * POST /api/scheduled/expire-invitations
 * Expire stale invitations
 *
 * Call this daily via cron:
 * 0 11 * * * curl -X POST https://api.emotix.co/api/scheduled/expire-invitations -H "X-Cron-Secret: YOUR_SECRET"
 */
router.post('/expire-invitations', async (req: Request, res: Response) => {
  try {
    const cronSecret = req.headers['x-cron-secret'];
    const expectedSecret = process.env.CRON_SECRET;

    if (expectedSecret && cronSecret !== expectedSecret) {
      logger.warn('Unauthorized cron request attempt', { ip: req.ip, path: req.path });
      return res.status(401).json({ error: 'Unauthorized' });
    }

    logger.info('[CRON] Starting invitation expiry job');
    const expiredCount = await InvitationService.expireStaleInvitations();
    logger.info('[CRON] Invitation expiry job complete', { expiredCount });

    return res.json({ success: true, expiredCount });
  } catch (error) {
    logger.error('Invitation expiry cron job failed', {
      error: error instanceof Error ? error.message : 'Unknown',
    });
    return res.status(500).json({ success: false, error: 'Failed to expire invitations' });
  }
});

/**
 * GET /api/scheduled/health
 * Health check for scheduled tasks service
 */
router.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'scheduled-tasks' });
});

export default router;
