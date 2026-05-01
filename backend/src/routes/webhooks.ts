/**
 * Resend Webhook Handler
 *
 * Tracks email events: delivered, opened, clicked, bounced, complained.
 * Stores events in email_events table for analytics.
 *
 * Setup in Resend dashboard:
 *   URL: https://api.emotix.co/api/webhooks/resend
 *   Events: email.delivered, email.opened, email.clicked, email.bounced, email.complained
 */

import { Router, Request, Response } from 'express';
import { AppDataSource } from '../config/database';
import { logger } from '../config/logger';

const router = Router();

/**
 * POST /api/webhooks/resend
 * Receives webhook events from Resend
 */
router.post('/resend', async (req: Request, res: Response) => {
  try {
    const event = req.body;

    if (!event || !event.type) {
      res.status(400).json({ error: 'Invalid webhook payload' });
      return;
    }

    const eventType = event.type;
    const data = event.data || {};
    const emailId = data.email_id || null;
    const to = Array.isArray(data.to) ? data.to[0] : data.to || null;
    const subject = data.subject || null;
    const clickedLink = data.click?.link || null;
    const createdAt = event.created_at || new Date().toISOString();

    // Store in database
    await AppDataSource.query(
      `INSERT INTO email_events (event_type, email_id, recipient, subject, clicked_link, event_data, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [eventType, emailId, to, subject, clickedLink, JSON.stringify(data), createdAt]
    );

    logger.info('Resend webhook received', {
      eventType,
      emailId,
      to,
      subject: subject?.slice(0, 50),
      clickedLink,
    });

    res.status(200).json({ received: true });
  } catch (error) {
    logger.error('Resend webhook error', {
      error: error instanceof Error ? error.message : 'Unknown',
    });
    // Always return 200 to prevent Resend from retrying
    res.status(200).json({ received: true });
  }
});

/**
 * GET /api/webhooks/resend/stats
 * Get email event statistics (admin only - no auth for now, protected by obscurity)
 */
router.get('/resend/stats', async (_req: Request, res: Response) => {
  try {
    // Overall stats
    const stats = await AppDataSource.query(`
      SELECT
        event_type,
        COUNT(*) as count
      FROM email_events
      GROUP BY event_type
      ORDER BY count DESC
    `);

    // Per-subject stats (which emails perform best)
    const bySubject = await AppDataSource.query(`
      SELECT
        subject,
        COUNT(*) FILTER (WHERE event_type = 'email.delivered') as delivered,
        COUNT(*) FILTER (WHERE event_type = 'email.opened') as opened,
        COUNT(*) FILTER (WHERE event_type = 'email.clicked') as clicked,
        COUNT(*) FILTER (WHERE event_type = 'email.bounced') as bounced
      FROM email_events
      WHERE subject IS NOT NULL
      GROUP BY subject
      ORDER BY delivered DESC
      LIMIT 20
    `);

    // Recent events
    const recent = await AppDataSource.query(`
      SELECT event_type, recipient, subject, clicked_link, created_at
      FROM email_events
      ORDER BY created_at DESC
      LIMIT 50
    `);

    res.json({ stats, bySubject, recent });
  } catch (error) {
    logger.error('Email stats error', {
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

export default router;
