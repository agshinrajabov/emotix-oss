/**
 * Market Validation Routes
 *
 * Endpoints for validation reports, market watch, and alerts.
 *
 * Branch: 052-market-validation-engine
 */

import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { AppDataSource } from '../config/database';
import { ValidationReport, ValidationReportStatus } from '../models/ValidationReport';
import { EvidenceItem } from '../models/EvidenceItem';
import { MarketWatch } from '../models/MarketWatch';
import { MarketAlert } from '../models/MarketAlert';
import { Project } from '../models/Project';
import { MarketWatchService } from '../services/MarketWatchService';
import { logger } from '../config/logger';
import { z } from 'zod';
import { PDFService } from '../services/PDFService';
import { generateValidationReportHtml } from '../services/validation-report-html';
import { validationLimiter, exportLimiter } from '../middleware/rateLimiter';
import { validateUUID } from '../middleware/validateUUID';

// ── Zod schemas for Market Watch endpoints ───────────────────────────────────

const enableMarketWatchSchema = z.object({
  frequency: z.enum(['daily', 'weekly', 'biweekly']),
  ideaDescription: z.string().min(5).max(2000),
  alertPreferences: z.object({
    email: z.boolean(),
    inApp: z.boolean(),
    alertOn: z.object({
      newCompetitor: z.boolean(),
      discussionSpike: z.boolean(),
      pricingChange: z.boolean(),
      fundingAnnouncement: z.boolean(),
      scoreChange: z.boolean(),
    }),
    minimumSeverity: z.enum(['low', 'medium', 'high', 'critical']),
  }).optional(),
});

const updateMarketWatchSchema = z.object({
  action: z.enum(['pause', 'resume']).optional(),
  frequency: z.enum(['daily', 'weekly', 'biweekly']).optional(),
});

const router = Router();

// ── Validation Reports ────────────────────────────────────────────────────────

/**
 * GET /api/validation/projects/:projectId/reports
 * List validation reports for a project
 */
router.get('/projects/:projectId/reports', validateUUID('projectId'), async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const limit = parseInt(req.query.limit as string) || 10;
    const offset = parseInt(req.query.offset as string) || 0;
    const status = req.query.status as string | undefined;

    const reportRepo = AppDataSource.getRepository(ValidationReport);
    const qb = reportRepo.createQueryBuilder('report')
      .where('report.projectId = :projectId', { projectId })
      .orderBy('report.createdAt', 'DESC')
      .skip(offset)
      .take(limit);

    if (status) {
      qb.andWhere('report.status = :status', { status });
    }

    const [reports, total] = await qb.getManyAndCount();

    res.json({
      reports: reports.map((r) => ({
        id: r.id,
        ideaDescription: r.ideaDescription,
        overallScore: r.overallScore,
        overallLabel: r.overallLabel,
        status: r.status,
        version: r.version,
        evidenceCount: r.evidenceStats?.totalResults || 0,
        sourceCoverage: r.evidenceStats ? Object.keys(r.evidenceStats.bySource).filter((k) => (r.evidenceStats!.bySource[k] || 0) > 0) : [],
        executionTimeMs: r.executionTimeMs,
        createdAt: r.createdAt,
      })),
      total,
      limit,
      offset,
    });
  } catch (error) {
    logger.error('Failed to list validation reports', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to list validation reports' });
  }
});

/**
 * GET /api/validation/reports/:reportId
 * Get full validation report with evidence
 */
router.get('/reports/:reportId', validateUUID('reportId'), async (req: Request, res: Response) => {
  try {
    const { reportId } = req.params;

    const reportRepo = AppDataSource.getRepository(ValidationReport);
    const report = await reportRepo.findOne({
      where: { id: reportId },
      relations: ['evidenceItems'],
    });

    if (!report) {
      return res.status(404).json({ error: 'Validation report not found' });
    }

    res.json({
      id: report.id,
      projectId: report.projectId,
      ideaDescription: report.ideaDescription,
      status: report.status,
      overallScore: report.overallScore,
      overallLabel: report.overallLabel,
      scores: report.scores,
      recommendations: report.recommendations,
      evidence: report.evidenceItems.map((e) => ({
        id: e.id,
        sourceCategory: e.sourceCategory,
        sourceUrl: e.sourceUrl,
        sourceTitle: e.sourceTitle,
        snippet: e.snippet,
        publishedAt: e.publishedAt,
        sentiment: e.sentiment,
        relevanceScore: e.relevanceScore,
        evidenceType: e.evidenceType,
        metadata: e.metadata,
      })),
      evidenceStats: report.evidenceStats,
      searchQueries: report.searchQueries,
      executionTimeMs: report.executionTimeMs,
      version: report.version,
      parentReportId: report.parentReportId,
      createdAt: report.createdAt,
    });
  } catch (error) {
    logger.error('Failed to get validation report', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to get validation report' });
  }
});

/**
 * GET /api/validation/reports/:reportId/compare/:compareReportId
 * Compare two validation reports
 */
router.get('/reports/:reportId/compare/:compareReportId', validateUUID('reportId', 'compareReportId'), async (req: Request, res: Response) => {
  try {
    const { reportId, compareReportId } = req.params;
    const reportRepo = AppDataSource.getRepository(ValidationReport);

    const [report1, report2] = await Promise.all([
      reportRepo.findOne({ where: { id: reportId }, relations: ['evidenceItems'] }),
      reportRepo.findOne({ where: { id: compareReportId }, relations: ['evidenceItems'] }),
    ]);

    if (!report1 || !report2) {
      return res.status(404).json({ error: 'One or both reports not found' });
    }

    const scoreDelta = (r1Score: number | null, r2Score: number | null) =>
      r1Score != null && r2Score != null ? Math.round((r2Score - r1Score) * 10) / 10 : null;

    const roundDelta = (from: number, to: number) => Math.round((to - from) * 10) / 10;

    // Detect new competitors: competitor evidence URLs in report2 that don't appear in report1
    const report1CompetitorUrls = new Set(
      report1.evidenceItems
        .filter((e) => e.evidenceType === 'competitor')
        .map((e) => e.sourceUrl),
    );
    const newCompetitors = report2.evidenceItems
      .filter((e) => e.evidenceType === 'competitor' && !report1CompetitorUrls.has(e.sourceUrl))
      .map((e) => ({
        sourceUrl: e.sourceUrl,
        sourceTitle: e.sourceTitle,
        sourceCategory: e.sourceCategory,
        snippet: e.snippet,
      }));

    res.json({
      report1: { id: report1.id, overallScore: report1.overallScore, scores: report1.scores, createdAt: report1.createdAt },
      report2: { id: report2.id, overallScore: report2.overallScore, scores: report2.scores, createdAt: report2.createdAt },
      changes: {
        overallScoreDelta: scoreDelta(report1.overallScore, report2.overallScore),
        dimensions: report1.scores && report2.scores ? {
          demandStrength: { from: report1.scores.demandStrength.score, to: report2.scores.demandStrength.score, delta: roundDelta(report1.scores.demandStrength.score, report2.scores.demandStrength.score) },
          competitionDensity: { from: report1.scores.competitionDensity.score, to: report2.scores.competitionDensity.score, delta: roundDelta(report1.scores.competitionDensity.score, report2.scores.competitionDensity.score) },
          willingnessToPay: { from: report1.scores.willingnessToPay.score, to: report2.scores.willingnessToPay.score, delta: roundDelta(report1.scores.willingnessToPay.score, report2.scores.willingnessToPay.score) },
          marketTiming: { from: report1.scores.marketTiming.score, to: report2.scores.marketTiming.score, delta: roundDelta(report1.scores.marketTiming.score, report2.scores.marketTiming.score) },
          accessibility: { from: report1.scores.accessibility.score, to: report2.scores.accessibility.score, delta: roundDelta(report1.scores.accessibility.score, report2.scores.accessibility.score) },
        } : null,
        newEvidence: report2.evidenceItems.length,
        previousEvidence: report1.evidenceItems.length,
        evidenceDelta: report2.evidenceItems.length - report1.evidenceItems.length,
        newCompetitors,
        newCompetitorCount: newCompetitors.length,
      },
    });
  } catch (error) {
    logger.error('Failed to compare reports', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to compare reports' });
  }
});

// ── Report Export ─────────────────────────────────────────────────────────────

/**
 * GET /api/validation/reports/:reportId/export?format=pdf|html
 * Export validation report as PDF or printable HTML
 */
router.get('/reports/:reportId/export', validateUUID('reportId'), exportLimiter, async (req: Request, res: Response) => {
  try {
    const { reportId } = req.params;
    const format = (req.query.format as string) || 'html';

    const reportRepo = AppDataSource.getRepository(ValidationReport);
    const report = await reportRepo.findOne({
      where: { id: reportId },
      relations: ['evidenceItems'],
    });

    if (!report) {
      return res.status(404).json({ error: 'Validation report not found' });
    }

    if (report.status !== 'completed' && report.status !== 'partial') {
      return res.status(400).json({ error: 'Report is not yet completed' });
    }

    const html = generateValidationReportHtml(report, report.evidenceItems);

    if (format === 'pdf') {
      try {
        const pdfBuffer = await PDFService.generateReportPDF(html, 'portrait');
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="validation-report-${reportId}.pdf"`);
        return res.send(pdfBuffer);
      } catch (pdfErr) {
        logger.warn('PDF generation failed, falling back to HTML', {
          error: pdfErr instanceof Error ? pdfErr.message : 'Unknown',
        });
        // Fall through to HTML
      }
    }

    // Default: return printable HTML
    // When format=pdf but PDF generation failed (fallback), auto-trigger print dialog
    const printScript = format === 'pdf'
      ? '<script>window.onload = function() { window.print(); }</script>'
      : '';
    const htmlWithPrint = printScript
      ? html.replace('</body>', `${printScript}\n</body>`)
      : html;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `inline; filename="validation-report-${reportId}.html"`);
    return res.send(htmlWithPrint);
  } catch (error) {
    logger.error('Failed to export validation report', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to export validation report' });
  }
});

// ── Share Link Generation ─────────────────────────────────────────────────────

/**
 * POST /api/validation/reports/:reportId/share
 * Generate a shareable link for a validation report
 */
router.post('/reports/:reportId/share', validateUUID('reportId'), exportLimiter, async (req: Request, res: Response) => {
  try {
    const { reportId } = req.params;

    const reportRepo = AppDataSource.getRepository(ValidationReport);
    const report = await reportRepo.findOne({ where: { id: reportId } });

    if (!report) {
      return res.status(404).json({ error: 'Validation report not found' });
    }

    // Reuse existing share token if one exists
    const shareToken = report.shareToken || crypto.randomUUID();
    if (!report.shareToken) {
      await reportRepo.update(reportId, { shareToken });
    }

    const baseUrl = process.env.FRONTEND_URL || 'https://app.emotix.co';
    res.status(201).json({
      shareToken,
      shareUrl: `${baseUrl}/share/validation/${shareToken}`,
    });
  } catch (error) {
    logger.error('Failed to generate share link', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to generate share link' });
  }
});

// ── Market Watch ──────────────────────────────────────────────────────────────

/**
 * GET /api/validation/projects/:projectId/market-watch
 * Get Market Watch status for a project
 */
router.get('/projects/:projectId/market-watch', validateUUID('projectId'), async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const watchRepo = AppDataSource.getRepository(MarketWatch);

    const watch = await watchRepo.findOne({
      where: { projectId, status: 'active' as any },
    });

    if (!watch) {
      return res.status(404).json({ error: 'No active Market Watch for this project' });
    }

    res.json(watch);
  } catch (error) {
    logger.error('Failed to get market watch', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to get market watch status' });
  }
});

/**
 * POST /api/validation/projects/:projectId/market-watch
 * Enable Market Watch for a project
 */
router.post('/projects/:projectId/market-watch', validateUUID('projectId'), validationLimiter, async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const parsed = enableMarketWatchSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid request body', details: parsed.error.flatten() });
    }

    // Extract userId and workspaceId from the authenticated request
    const userId = (req as any).userId || (req as any).user?.id;
    const workspaceId = (req as any).workspaceId || req.query.workspaceId as string;

    if (!userId || !workspaceId) {
      return res.status(400).json({ error: 'userId and workspaceId are required' });
    }

    const watch = await MarketWatchService.enable(projectId, userId, workspaceId, {
      frequency: parsed.data.frequency,
      ideaDescription: parsed.data.ideaDescription,
      alertPreferences: parsed.data.alertPreferences,
    });

    res.status(201).json(watch);
  } catch (error) {
    logger.error('Failed to enable market watch', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to enable market watch' });
  }
});

/**
 * PATCH /api/validation/market-watch/:watchId
 * Update Market Watch status (pause/resume) or frequency
 */
router.patch('/market-watch/:watchId', validateUUID('watchId'), async (req: Request, res: Response) => {
  try {
    const { watchId } = req.params;
    const parsed = updateMarketWatchSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid request body', details: parsed.error.flatten() });
    }

    const { action, frequency } = parsed.data;
    let watch: MarketWatch;

    if (action === 'pause') {
      watch = await MarketWatchService.pause(watchId);
    } else if (action === 'resume') {
      watch = await MarketWatchService.resume(watchId);
    } else if (frequency) {
      // Update frequency: disable and re-enable with new frequency
      const watchRepo = AppDataSource.getRepository(MarketWatch);
      const existing = await watchRepo.findOne({ where: { id: watchId } });
      if (!existing) {
        return res.status(404).json({ error: 'Market watch not found' });
      }

      await MarketWatchService.disable(watchId);
      watch = await MarketWatchService.enable(
        existing.projectId,
        existing.userId,
        existing.workspaceId,
        {
          frequency,
          ideaDescription: existing.ideaDescription,
          alertPreferences: existing.alertPreferences || undefined,
        },
      );
    } else {
      return res.status(400).json({ error: 'Provide action (pause/resume) or frequency' });
    }

    res.json(watch);
  } catch (error) {
    logger.error('Failed to update market watch', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to update market watch' });
  }
});

/**
 * DELETE /api/validation/market-watch/:watchId
 * Disable and remove Market Watch
 */
router.delete('/market-watch/:watchId', validateUUID('watchId'), async (req: Request, res: Response) => {
  try {
    const { watchId } = req.params;
    await MarketWatchService.disable(watchId);
    res.status(204).send();
  } catch (error) {
    logger.error('Failed to disable market watch', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to disable market watch' });
  }
});

/**
 * GET /api/validation/market-watch/:watchId/alerts
 * List alerts for a Market Watch
 */
router.get('/market-watch/:watchId/alerts', validateUUID('watchId'), async (req: Request, res: Response) => {
  try {
    const { watchId } = req.params;
    const status = req.query.status as string | undefined;
    const severity = req.query.severity as string | undefined;
    const limit = parseInt(req.query.limit as string) || 20;
    const offset = parseInt(req.query.offset as string) || 0;

    const alertRepo = AppDataSource.getRepository(MarketAlert);
    const qb = alertRepo.createQueryBuilder('alert')
      .where('alert.marketWatchId = :watchId', { watchId })
      .orderBy('alert.createdAt', 'DESC')
      .skip(offset)
      .take(limit);

    if (status) qb.andWhere('alert.status = :status', { status });
    if (severity) qb.andWhere('alert.severity = :severity', { severity });

    const [alerts, total] = await qb.getManyAndCount();

    const unreadCount = await alertRepo.count({
      where: { marketWatchId: watchId, status: 'unread' as any },
    });

    res.json({ alerts, total, unreadCount });
  } catch (error) {
    logger.error('Failed to list market alerts', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to list market alerts' });
  }
});

/**
 * PATCH /api/validation/market-alerts/:alertId
 * Update alert status
 */
router.patch('/market-alerts/:alertId', validateUUID('alertId'), async (req: Request, res: Response) => {
  try {
    const { alertId } = req.params;
    const { status } = req.body;

    if (!['read', 'dismissed'].includes(status)) {
      return res.status(400).json({ error: 'Status must be "read" or "dismissed"' });
    }

    const alertRepo = AppDataSource.getRepository(MarketAlert);
    await alertRepo.update(alertId, { status });

    const updated = await alertRepo.findOne({ where: { id: alertId } });
    res.json(updated);
  } catch (error) {
    logger.error('Failed to update alert', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to update alert' });
  }
});

// ── Follow-Up Suggestions ─────────────────────────────────────────────────────

/**
 * GET /api/validation/reports/:reportId/suggestions
 * Generate evidence-informed follow-up suggestions based on validation scores
 */
router.get('/reports/:reportId/suggestions', validateUUID('reportId'), async (req: Request, res: Response) => {
  try {
    const { reportId } = req.params;
    const reportRepo = AppDataSource.getRepository(ValidationReport);
    const report = await reportRepo.findOne({
      where: { id: reportId },
      relations: ['evidenceItems'],
    });

    if (!report) {
      return res.json({ suggestions: [] }); // Graceful degradation — no report = no suggestions
    }

    // Hardcoded suggestions replaced by dynamic AI suggestions via SuggestionGeneratorService (057)
    // Return empty — frontend now uses WebSocket-delivered suggestions from SuggestionChips
    res.json({ suggestions: [] });
  } catch (error) {
    logger.error('Failed to generate follow-up suggestions', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to generate suggestions' });
  }
});

// ── Market Summary ───────────────────────────────────────────────────────────

/**
 * GET /api/validation/projects/:projectId/market-summary
 * Returns the project's accumulated marketContext JSONB field plus the latest validation report ID.
 */
router.get('/projects/:projectId/market-summary', validateUUID('projectId'), async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const projectRepo = AppDataSource.getRepository(Project);
    const project = await projectRepo.findOne({ where: { id: projectId } });

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const reportRepo = AppDataSource.getRepository(ValidationReport);
    const latestReport = await reportRepo.findOne({
      where: { projectId, status: 'completed' as any },
      order: { createdAt: 'DESC' },
      select: ['id', 'overallScore', 'overallLabel', 'createdAt'],
    });

    res.json({
      marketContext: project.marketContext ?? null,
      latestReport: latestReport
        ? {
            id: latestReport.id,
            score: latestReport.overallScore,
            label: latestReport.overallLabel,
            date: latestReport.createdAt,
          }
        : null,
    });
  } catch (error) {
    logger.error('Failed to get market summary', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to get market summary' });
  }
});

// ── Market Timeline ───────────────────────────────────────────────────────

/**
 * GET /api/validation/projects/:projectId/market-timeline
 * Returns score history from validation reports and alert timeline events
 */
router.get('/projects/:projectId/market-timeline', validateUUID('projectId'), async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;

    // Get all validation reports for score history
    const reportRepo = AppDataSource.getRepository(ValidationReport);
    const reports = await reportRepo.find({
      where: { projectId },
      order: { createdAt: 'ASC' },
      select: ['id', 'overallScore', 'overallLabel', 'status', 'createdAt', 'isRevalidation'],
    });

    const scoreHistory = reports
      .filter(r => r.status === 'completed' && r.overallScore != null)
      .map(r => ({
        date: r.createdAt,
        score: r.overallScore,
        label: r.overallLabel,
        isRevalidation: r.isRevalidation,
      }));

    // Get all market alerts for timeline events
    const watchRepo = AppDataSource.getRepository(MarketWatch);
    const watch = await watchRepo.findOne({ where: { projectId } });

    let timeline: Array<{
      date: Date;
      type: string;
      severity: string;
      title: string;
      description: string;
      status: string;
    }> = [];

    if (watch) {
      const alertRepo = AppDataSource.getRepository(MarketAlert);
      const alerts = await alertRepo.find({
        where: { marketWatchId: watch.id },
        order: { createdAt: 'DESC' },
        take: 50,
      });

      timeline = alerts.map(a => ({
        date: a.createdAt,
        type: a.alertType,
        severity: a.severity,
        title: a.title,
        description: a.description,
        status: a.status,
      }));
    }

    res.json({ scoreHistory, timeline, watchStatus: watch?.status || null });
  } catch (error) {
    logger.error('Failed to get market timeline', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to get market timeline' });
  }
});

// ── MVP Builder Plan ─────────────────────────────────────────────────────────

/**
 * GET /api/validation/projects/:projectId/mvp-plan
 * Get the MVP builder plan with step statuses based on validation score and lifecycle
 */
router.get('/projects/:projectId/mvp-plan', validateUUID('projectId'), async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const reportRepo = AppDataSource.getRepository(ValidationReport);

    // Get latest completed report
    const report = await reportRepo.findOne({
      where: { projectId, status: 'completed' as any },
      order: { createdAt: 'DESC' },
    });

    if (!report || !report.overallScore || report.overallScore < 6) {
      return res.json({
        eligible: false,
        validationScore: report?.overallScore || null,
        reason: report
          ? 'Validation score must be 6 or higher to access MVP Builder'
          : 'No validation report found',
        steps: [],
      });
    }

    // Check which steps have been completed by looking at project lifecycle
    const projectRepo = AppDataSource.getRepository(Project);
    const project = await projectRepo.findOne({ where: { id: projectId } });
    const lifecycle = project?.lifecycleStatus;

    const steps = [
      {
        step: 'design',
        title: 'Evidence-Informed Wireframes',
        description: `Create wireframes based on ${report.evidenceStats?.totalResults || 0} real user complaints`,
        status: lifecycle?.design?.completed ? 'completed' : 'available',
        completedAt: lifecycle?.design?.completedAt || null,
      },
      {
        step: 'architecture',
        title: 'Technical Architecture',
        description: 'Recommend tech stack based on your idea requirements',
        status: lifecycle?.design?.completed
          ? (lifecycle?.build?.completed ? 'completed' : 'available')
          : 'locked',
        completedAt: lifecycle?.build?.completedAt || null,
      },
      {
        step: 'landing',
        title: 'Landing Page',
        description: 'Generate copy from validated value propositions and competitor positioning',
        status: lifecycle?.design?.completed
          ? (lifecycle?.launch?.completed ? 'completed' : 'available')
          : 'locked',
        completedAt: lifecycle?.launch?.completedAt || null,
      },
      {
        step: 'deploy',
        title: 'Deploy to Staging',
        description: 'One-click Cloudflare Pages deployment',
        status: lifecycle?.build?.completed ? 'available' : 'locked',
        completedAt: lifecycle?.launch?.completedAt || null,
      },
    ];

    const currentStep = steps.find(s => s.status === 'available')?.step || 'design';

    res.json({
      eligible: true,
      validationScore: report.overallScore,
      steps,
      currentStep,
    });
  } catch (error) {
    logger.error('Failed to get MVP plan', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to get MVP plan' });
  }
});

/**
 * POST /api/validation/projects/:projectId/mvp-plan/steps/:step/start
 * Start an MVP step — returns an evidence-informed prompt for the frontend to send as a session message
 */
router.post('/projects/:projectId/mvp-plan/steps/:step/start', validateUUID('projectId'), async (req: Request, res: Response) => {
  try {
    const { projectId, step } = req.params;

    const validSteps = ['design', 'architecture', 'landing', 'deploy'];
    if (!validSteps.includes(step)) {
      return res.status(400).json({ error: `Invalid step. Must be one of: ${validSteps.join(', ')}` });
    }

    // Generate the evidence-informed prompt for this step
    const { EvidenceInjectionService } = await import('../services/EvidenceInjectionService');
    const stepPrompt = await EvidenceInjectionService.getMVPStepPrompt(projectId, step);

    if (!stepPrompt) {
      return res.status(400).json({ error: 'No validation evidence available for this step' });
    }

    // Short display text for the chat bubble (user-friendly)
    const stepDisplayText: Record<string, string> = {
      design: 'Design wireframes for my MVP based on validation evidence',
      architecture: 'Recommend a tech stack for my MVP',
      landing: 'Generate landing page copy based on validated pain points',
      deploy: 'Deploy my landing page to a staging URL',
    };

    // Return the full prompt + short display text
    res.json({
      step,
      prompt: stepPrompt,
      displayContent: stepDisplayText[step] ?? `Start ${step} step`,
    });
  } catch (error) {
    logger.error('Failed to start MVP step', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to start MVP step' });
  }
});

// ── Re-Validation ─────────────────────────────────────────────────────────────

/**
 * POST /api/validation/projects/:projectId/revalidate
 * Start a re-validation run combining fresh market scan with historical data
 */
router.post('/projects/:projectId/revalidate', validateUUID('projectId'), validationLimiter, async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;

    // Get the original validation report
    const reportRepo = AppDataSource.getRepository(ValidationReport);
    const originalReport = await reportRepo.findOne({
      where: { projectId, status: 'completed' as any, isRevalidation: false },
      order: { createdAt: 'DESC' },
    });

    if (!originalReport) {
      return res.status(404).json({ error: 'No original validation report found for this project' });
    }

    // Check if GA is connected (optional — re-validation works without it)
    let analyticsSnapshot = null;
    try {
      const { Integration } = await import('../models/Integration');
      const integrationRepo = AppDataSource.getRepository(Integration);
      const gaIntegration = await integrationRepo.findOne({
        where: { workspaceId: originalReport.workspaceId, type: 'google_analytics', status: 'active' },
      });
      if (gaIntegration) {
        analyticsSnapshot = { connected: true, dataAvailable: false, note: 'GA connected — data overlay available in future update' };
      }
    } catch {
      // GA integration not available — proceed without analytics
    }

    // Deduct credits for re-validation (same as market_validation: 3 credits)
    const userId = (req as any).userId || (req as any).user?.id || originalReport.userId;
    if (userId) {
      try {
        const { CreditService } = await import('../services/CreditService');
        const balance = await CreditService.getBalance(userId);
        if (balance.total < 3) {
          return res.status(402).json({ error: 'Insufficient credits for re-validation (requires 3 credits)' });
        }
        const deducted = await CreditService.deductCredits({
          userId,
          amount: 3,
          description: 'Market re-validation',
          metadata: { projectId, reportId: originalReport.id, type: 'revalidation' },
        });
        if (!deducted) {
          return res.status(402).json({ error: 'Insufficient credits for re-validation (requires 3 credits)' });
        }
      } catch (creditError) {
        logger.warn('Credit deduction failed for re-validation', {
          error: creditError instanceof Error ? creditError.message : 'Unknown',
          userId,
          projectId,
        });
        // Proceed anyway — credit system failure should not block validation
      }
    }

    // Create a new re-validation report
    const revalidationReport = reportRepo.create({
      projectId,
      workspaceId: originalReport.workspaceId,
      userId: originalReport.userId,
      ideaDescription: originalReport.ideaDescription,
      status: 'running' as ValidationReportStatus,
      isRevalidation: true,
      parentReportId: originalReport.id,
      previousScore: originalReport.overallScore,
      analyticsSnapshot,
      version: (originalReport.version || 1) + 1,
    });
    const saved = await reportRepo.save(revalidationReport);

    // Trigger the validate_market tool asynchronously
    const { executeMarketValidation } = await import('../tools/marketValidationTool');

    // Run validation in background (don't await — return immediately)
    executeMarketValidation({
      ideaDescription: originalReport.ideaDescription,
      _workflowContext: {
        projectId,
        workspaceId: originalReport.workspaceId,
      },
    }).then(async (result) => {
      try {
        const data = JSON.parse(result);
        if (data && !data.error && data.overallScore !== undefined) {
          await reportRepo.update(saved.id, {
            status: 'completed' as ValidationReportStatus,
            overallScore: data.overallScore,
            overallLabel: data.overallLabel,
            scores: data.scores,
            recommendations: data.recommendations,
            evidenceStats: data.evidenceStats,
            searchQueries: data.searchQueries,
            executionTimeMs: data.executionTimeMs,
          });
        } else {
          await reportRepo.update(saved.id, { status: 'failed' as ValidationReportStatus });
        }
      } catch (e) {
        await reportRepo.update(saved.id, { status: 'failed' as ValidationReportStatus });
      }
    }).catch(async () => {
      await reportRepo.update(saved.id, { status: 'failed' as ValidationReportStatus });
    });

    res.status(202).json({
      revalidationReportId: saved.id,
      status: 'running',
      includesAnalytics: !!analyticsSnapshot,
      previousScore: originalReport.overallScore,
      message: 'Re-validation started. Combining fresh market scan with historical data...',
    });
  } catch (error) {
    logger.error('Failed to start re-validation', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to start re-validation' });
  }
});

// ── Founder Journey ───────────────────────────────────────────────────────────

/**
 * GET /api/validation/projects/:projectId/journey
 * Returns the founder journey stages, current stage, and score history
 */
router.get('/projects/:projectId/journey', validateUUID('projectId'), async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const projectRepo = AppDataSource.getRepository(Project);
    const project = await projectRepo.findOne({ where: { id: projectId } });

    if (!project) return res.status(404).json({ error: 'Project not found' });

    const lifecycle = project.lifecycleStatus || {};
    const stageNames = ['validate', 'research', 'design', 'build', 'launch', 'measure'] as const;
    const stages = stageNames.map(stage => ({
      stage,
      completed: lifecycle[stage]?.completed || false,
      completedAt: lifecycle[stage]?.completedAt || null,
    }));

    const currentStage = stages.find(s => !s.completed)?.stage || 'measure';

    // Get score history
    const reportRepo = AppDataSource.getRepository(ValidationReport);
    const reports = await reportRepo.find({
      where: { projectId, status: 'completed' as any },
      order: { createdAt: 'ASC' },
      select: ['overallScore', 'createdAt', 'isRevalidation'],
    });

    const scoreHistory = reports
      .filter(r => r.overallScore != null)
      .map(r => ({ score: r.overallScore, date: r.createdAt, isRevalidation: r.isRevalidation }));

    res.json({ stages, currentStage, scoreHistory });
  } catch (error) {
    logger.error('Failed to get journey', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to get journey' });
  }
});

// ── Public Share ──────────────────────────────────────────────────────────────

/**
 * GET /api/public/validation/:token
 * Public endpoint — no auth required
 */
router.get('/public/:token', async (req: Request, res: Response) => {
  try {
    const { token } = req.params;
    const reportRepo = AppDataSource.getRepository(ValidationReport);

    const report = await reportRepo.findOne({
      where: { shareToken: token },
      relations: ['evidenceItems'],
    });

    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }

    res.json({
      id: report.id,
      ideaDescription: report.ideaDescription,
      overallScore: report.overallScore,
      overallLabel: report.overallLabel,
      scores: report.scores,
      recommendations: report.recommendations,
      evidence: report.evidenceItems.map((e) => ({
        sourceCategory: e.sourceCategory,
        sourceUrl: e.sourceUrl,
        sourceTitle: e.sourceTitle,
        snippet: e.snippet,
        publishedAt: e.publishedAt,
        sentiment: e.sentiment,
        evidenceType: e.evidenceType,
      })),
      evidenceStats: report.evidenceStats,
      createdAt: report.createdAt,
    });
  } catch (error) {
    logger.error('Failed to get public report', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to get report' });
  }
});

export default router;
