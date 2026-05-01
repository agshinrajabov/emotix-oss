import { Router, Request, Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/auth';
import { emailSequenceService } from '../services/EmailSequenceService';
import { logger } from '../config/logger';

const router = Router();

/**
 * GET /api/email/unsubscribe/:token
 * Public — no auth required (CAN-SPAM compliance).
 */
router.get('/email/unsubscribe/:token', async (req: Request, res: Response): Promise<void> => {
  try {
    const { token } = req.params;
    const result = await emailSequenceService.handleUnsubscribe(token);

    if (!result.success) {
      res.status(400).send(`
        <html><body style="font-family:Inter,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f8f8f8">
          <div style="text-align:center;padding:40px;background:#fff;border-radius:12px;border:1px solid #e7e7e9">
            <h2 style="color:#dc2626">Invalid or Expired Link</h2>
            <p style="color:#636466">This unsubscribe link is no longer valid.</p>
          </div>
        </body></html>
      `);
      return;
    }

    const typeLabel = result.sequenceType === 'weekly_digest' ? 'weekly digest' : 'email sequence';
    res.status(200).send(`
      <html><body style="font-family:Inter,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f8f8f8">
        <div style="text-align:center;padding:40px;background:#fff;border-radius:12px;border:1px solid #e7e7e9">
          <h2 style="color:#0f1013">Unsubscribed</h2>
          <p style="color:#636466">You've been unsubscribed from ${typeLabel} emails.</p>
          <p style="color:#636466;font-size:13px">You can re-enable notifications in your Emotix settings.</p>
        </div>
      </body></html>
    `);
  } catch (error) {
    logger.error('Unsubscribe failed', {
      token: req.params.token,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).send('Something went wrong. Please try again.');
  }
});

// All routes below require auth
router.use(authenticate);

/**
 * GET /api/email-sequences
 */
router.get('/email-sequences', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId!;
    const { status, projectId } = req.query;

    const sequences = await emailSequenceService.getSequences(userId, {
      status: status as string,
      projectId: projectId as string,
    });

    res.json({ sequences });
  } catch (error) {
    logger.error('Failed to fetch email sequences', {
      userId: req.userId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to fetch email sequences' });
  }
});

/**
 * GET /api/email-sequences/:sequenceId
 */
router.get('/email-sequences/:sequenceId', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { sequenceId } = req.params;
    const userId = req.userId!;

    const sequence = await emailSequenceService.getSequenceDetail(sequenceId);
    if (!sequence) {
      res.status(404).json({ error: 'Sequence not found' });
      return;
    }
    if (sequence.userId !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    res.json(sequence);
  } catch (error) {
    logger.error('Failed to fetch email sequence detail', {
      sequenceId: req.params.sequenceId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to fetch email sequence' });
  }
});

export default router;
