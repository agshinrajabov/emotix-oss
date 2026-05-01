import { Router, Response } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { superadminAuth } from '../middleware/superadmin';
import { CsrfService } from '../services/CsrfService';
import { logger } from '../config/logger';
import { PromoCodeService } from '../services/PromoCodeService';
import {
  createPromoCodeSchema,
  updatePromoCodeSchema,
  togglePromoStatusSchema,
} from '../schemas/promo.schemas';
import { ZodError } from 'zod';

const router = Router();

// CSRF protection for all promo admin mutations
router.use((req, res, next) => {
  return CsrfService.protect()(req, res, next);
});

// ── List promo codes ──────────────────────────────────────────────────────
router.get('/', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const page = Math.max(1, parseInt((req.query['page'] as string) || '1', 10));
    const rawLimit = parseInt((req.query['limit'] as string) || '20', 10);
    const limit = Math.min(100, Math.max(1, rawLimit));
    const search = req.query['search'] as string | undefined;
    const status = req.query['status'] as string | undefined;
    const channel = req.query['channel'] as string | undefined;
    const sortBy = req.query['sortBy'] as string | undefined;
    const sortOrder = req.query['sortOrder'] as 'asc' | 'desc' | undefined;

    const result = await PromoCodeService.listPromoCodes({
      page,
      limit,
      search,
      status,
      channel,
      sortBy,
      sortOrder,
    });

    res.json(result);
  } catch (e: any) {
    logger.error('GET /promo error', { error: e.message });
    res.status(e.status || e.statusCode || 500).json({ error: e.message });
  }
});

// ── Get analytics ─────────────────────────────────────────────────────────
router.get('/analytics', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const startDate = req.query['startDate'] as string | undefined;
    const endDate = req.query['endDate'] as string | undefined;
    const codeId = req.query['codeId'] as string | undefined;

    const result = await PromoCodeService.getAnalytics({ startDate, endDate, codeId });

    res.json(result);
  } catch (e: any) {
    logger.error('GET /promo/analytics error', { error: e.message });
    res.status(e.status || e.statusCode || 500).json({ error: e.message });
  }
});

// ── Export CSV ─────────────────────────────────────────────────────────────
router.get('/analytics/export', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const startDate = req.query['startDate'] as string | undefined;
    const endDate = req.query['endDate'] as string | undefined;
    const codeId = req.query['codeId'] as string | undefined;

    const csv = await PromoCodeService.exportCsv({ startDate, endDate, codeId });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="promo-analytics.csv"');
    res.send(csv);
  } catch (e: any) {
    logger.error('GET /promo/analytics/export error', { error: e.message });
    res.status(e.status || e.statusCode || 500).json({ error: e.message });
  }
});

// ── Get single promo code ─────────────────────────────────────────────────
router.get('/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const result = await PromoCodeService.getPromoCode(req.params['id']);
    res.json(result);
  } catch (e: any) {
    if (e.status === 404 || e.statusCode === 404) {
      return res.status(404).json({ error: e.message });
    }
    logger.error('GET /promo/:id error', { error: e.message });
    res.status(e.status || e.statusCode || 500).json({ error: e.message });
  }
});

// ── Create promo code ─────────────────────────────────────────────────────
router.post('/', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = createPromoCodeSchema.parse(req.body);
    const result = await PromoCodeService.createPromoCode(body as any);
    res.status(201).json(result);
  } catch (e: any) {
    if (e instanceof ZodError) return res.status(400).json({ error: 'Validation error', details: e.errors });
    if (e.status === 409) return res.status(409).json({ error: e.message });
    if (e.status === 400) return res.status(400).json({ error: e.message });
    logger.error('POST /promo error', { error: e.message, path: req.path });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Update promo code ─────────────────────────────────────────────────────
router.patch('/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = updatePromoCodeSchema.parse(req.body);
    const result = await PromoCodeService.updatePromoCode(req.params['id'], body);
    res.json(result);
  } catch (e: any) {
    if (e instanceof ZodError) return res.status(400).json({ error: 'Validation error', details: e.errors });
    if (e.status === 409) return res.status(409).json({ error: e.message });
    if (e.status === 404) return res.status(404).json({ error: e.message });
    if (e.status === 400) return res.status(400).json({ error: e.message });
    logger.error('PATCH /promo/:id error', { error: e.message, path: req.path });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Toggle promo code status ──────────────────────────────────────────────
router.patch('/:id/toggle', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = togglePromoStatusSchema.parse(req.body);
    const result = await PromoCodeService.toggleStatus(req.params['id'], body.status);
    res.json(result);
  } catch (e: any) {
    if (e instanceof ZodError) return res.status(400).json({ error: 'Validation error', details: e.errors });
    if (e.status === 404) return res.status(404).json({ error: e.message });
    if (e.status === 400) return res.status(400).json({ error: e.message });
    logger.error('PATCH /promo/:id/toggle error', { error: e.message, path: req.path });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Delete promo code ─────────────────────────────────────────────────────
router.delete('/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    await PromoCodeService.deletePromoCode(req.params['id']);
    res.json({ success: true });
  } catch (e: any) {
    if (e.status === 404 || e.statusCode === 404) {
      return res.status(404).json({ error: e.message });
    }
    logger.error('DELETE /promo/:id error', { error: e.message, path: req.path });
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
