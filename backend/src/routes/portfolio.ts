/**
 * Portfolio Routes
 *
 * Endpoints for listing validated ideas, comparing projects side-by-side,
 * exporting comparisons, and generating share links.
 *
 * Branch: 054-founder-lifecycle-platform
 */

import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';
import { ValidationReport } from '../models/ValidationReport';
import { PortfolioComparison } from '../models/PortfolioComparison';
import { MarketWatch } from '../models/MarketWatch';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { logger } from '../config/logger';
import { z } from 'zod';
import { exportLimiter, validationLimiter } from '../middleware/rateLimiter';
import { validateUUID } from '../middleware/validateUUID';
import { In } from 'typeorm';

// ── Zod schemas ──────────────────────────────────────────────────────────────

const compareSchema = z.object({
  projectIds: z
    .array(z.string().uuid())
    .min(2, 'Must compare at least 2 projects')
    .max(3, 'Cannot compare more than 3 projects'),
});

const router = Router();

// ── Portfolio Project Update (059-portfolio-dashboard) ────────────────────────

const UpdatePortfolioSchema = z.object({
  status: z.enum(['active', 'archived', 'completed', 'on_hold', 'cancelled']).optional(),
  starred: z.boolean().optional(),
  notes: z.string().max(500).nullable().optional(),
});

router.patch('/projects/:id', validateUUID('id'), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const parsed = UpdatePortfolioSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid input', details: parsed.error.issues });
    }

    const projectRepo = AppDataSource.getRepository(Project);
    const project = await projectRepo.findOne({ where: { id } });
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const updates: any = {};
    if (parsed.data.status !== undefined) updates.status = parsed.data.status;
    if (parsed.data.starred !== undefined) updates.starred = parsed.data.starred;
    if (parsed.data.notes !== undefined) updates.portfolioNotes = parsed.data.notes;

    await projectRepo.update(id, updates);

    res.json({ id, ...parsed.data });
  } catch (error) {
    logger.error('Portfolio project update failed', { error: error instanceof Error ? error.message : String(error) });
    res.status(500).json({ error: 'Failed to update project' });
  }
});

// ── List Validated Ideas in Workspace ─────────────────────────────────────────

/**
 * GET /api/portfolio/workspaces/:workspaceId
 * List all validated ideas in a workspace, sorted by overall score descending.
 * Only includes projects that have at least one completed validation report.
 */
router.get('/workspaces/:workspaceId', validateUUID('workspaceId'), async (req: Request, res: Response) => {
  try {
    const { workspaceId } = req.params;

    // 1. Find all projects in the workspace
    const projectRepo = AppDataSource.getRepository(Project);
    const projects = await projectRepo.find({
      where: { workspace: { id: workspaceId } },
      order: { createdAt: 'DESC' },
    });

    if (projects.length === 0) {
      return res.json({ ideas: [] });
    }

    const projectIds = projects.map((p) => p.id);

    // 2. For each project, find the latest completed validation report
    //    Using a raw query with DISTINCT ON for efficiency
    const reportRepo = AppDataSource.getRepository(ValidationReport);
    const latestReports = await reportRepo
      .createQueryBuilder('report')
      .where('report.projectId IN (:...projectIds)', { projectIds })
      .andWhere('report.status = :status', { status: 'completed' })
      .orderBy('report.projectId', 'ASC')
      .addOrderBy('report.createdAt', 'DESC')
      .distinctOn(['report.projectId'])
      .getMany();

    if (latestReports.length === 0) {
      return res.json({ ideas: [] });
    }

    // 3. Check which projects have active market watches
    const watchRepo = AppDataSource.getRepository(MarketWatch);
    const activeWatches = await watchRepo.find({
      where: {
        projectId: In(projectIds),
        status: 'active' as any,
      },
      select: ['projectId'],
    });
    const watchedProjectIds = new Set(activeWatches.map((w) => w.projectId));

    // 4. Build the response — only projects that have completed reports
    const projectMap = new Map(projects.map((p) => [p.id, p]));

    const ideas = latestReports
      .map((report) => {
        const project = projectMap.get(report.projectId);
        if (!project) return null;

        return {
          projectId: project.id,
          projectName: project.name,
          latestValidation: {
            reportId: report.id,
            overallScore: report.overallScore,
            overallLabel: report.overallLabel,
            evidenceCount: report.evidenceStats?.totalResults || 0,
            createdAt: report.createdAt,
          },
          starred: project.starred ?? false,
          notes: project.portfolioNotes ?? null,
          status: project.status,
          marketWatchEnabled: watchedProjectIds.has(project.id),
          stage: project.lifecycleStatus
            ? Object.entries(project.lifecycleStatus)
                .reverse()
                .find(([, v]) => v?.completed)?.[0] || 'validate'
            : project.stage || 'discovery',
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        const scoreA = a!.latestValidation.overallScore ?? 0;
        const scoreB = b!.latestValidation.overallScore ?? 0;
        return scoreB - scoreA;
      });

    res.json({ ideas });
  } catch (error) {
    logger.error('Failed to list portfolio ideas', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to list portfolio ideas' });
  }
});

// ── Compare Projects ──────────────────────────────────────────────────────────

/**
 * POST /api/portfolio/workspaces/:workspaceId/compare
 * Create a side-by-side comparison of 2-3 validated ideas with LLM recommendation.
 */
router.post('/workspaces/:workspaceId/compare', validateUUID('workspaceId'), validationLimiter, async (req: Request, res: Response) => {
  try {
    const { workspaceId } = req.params;
    const parsed = compareSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid request body', details: parsed.error.flatten() });
    }

    const { projectIds } = parsed.data;

    // Extract user context
    const userId = (req as any).userId || (req as any).user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // 1. Verify all projects belong to the workspace
    const projectRepo = AppDataSource.getRepository(Project);
    const projects = await projectRepo.find({
      where: projectIds.map((id) => ({ id, workspace: { id: workspaceId } })),
    });

    if (projects.length !== projectIds.length) {
      return res.status(400).json({
        error: 'One or more projects not found in this workspace',
        found: projects.length,
        expected: projectIds.length,
      });
    }

    // 2. Load the latest completed validation report for each project
    const reportRepo = AppDataSource.getRepository(ValidationReport);
    const reports: ValidationReport[] = [];

    for (const projectId of projectIds) {
      const report = await reportRepo.findOne({
        where: { projectId, status: 'completed' as any },
        relations: ['evidenceItems'],
        order: { createdAt: 'DESC' },
      });

      if (!report) {
        const project = projects.find((p) => p.id === projectId);
        return res.status(400).json({
          error: `Project "${project?.name || projectId}" has no completed validation report`,
        });
      }

      reports.push(report);
    }

    // 3. Build the LLM comparison prompt
    const projectMap = new Map(projects.map((p) => [p.id, p]));
    const ideaSummaries = reports.map((report) => {
      const project = projectMap.get(report.projectId);
      const topEvidence = report.evidenceItems
        .sort((a, b) => (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0))
        .slice(0, 3);

      return {
        name: project?.name || 'Unknown',
        overallScore: report.overallScore,
        overallLabel: report.overallLabel,
        dimensions: report.scores
          ? {
              demandStrength: report.scores.demandStrength.score,
              competitionDensity: report.scores.competitionDensity.score,
              willingnessToPay: report.scores.willingnessToPay.score,
              marketTiming: report.scores.marketTiming.score,
              accessibility: report.scores.accessibility.score,
            }
          : null,
        topEvidence: topEvidence.map((e) => ({
          source: e.sourceCategory,
          snippet: e.snippet?.substring(0, 200),
        })),
      };
    });

    const userPrompt = `Compare these ${ideaSummaries.length} validated startup ideas and recommend which one to pursue first:\n\n${ideaSummaries
      .map(
        (idea, i) =>
          `## Idea ${i + 1}: ${idea.name}\n- Overall Score: ${idea.overallScore}/10 (${idea.overallLabel})\n- Dimensions: ${
            idea.dimensions
              ? `Demand ${idea.dimensions.demandStrength}, Competition ${idea.dimensions.competitionDensity}, WTP ${idea.dimensions.willingnessToPay}, Timing ${idea.dimensions.marketTiming}, Access ${idea.dimensions.accessibility}`
              : 'N/A'
          }\n- Top Evidence:\n${idea.topEvidence.map((e) => `  - [${e.source}] ${e.snippet}`).join('\n')}`,
      )
      .join('\n\n')}\n\nProvide:\n1. A clear recommendation of which idea to pursue first and why\n2. Strengths and weaknesses of each idea\n3. Any synergies between the ideas\n4. Suggested next steps for the recommended idea`;

    let recommendation: string | null = null;

    try {
      const aiResponse = await UnifiedAIService.complete({
        taskTitle: 'Portfolio Comparison',
        taskDescription: 'Compare validated startup ideas and recommend which to pursue',
        systemPrompt:
          'You are a startup advisor with deep expertise in market validation. Compare the validated ideas presented and give a clear, actionable recommendation on which to pursue. Be specific, reference the evidence and scores, and explain your reasoning.',
        userPrompt,
        forceModel: 'gemini-flash',
        temperature: 0.3,
        maxTokens: 2048,
        workspaceId,
      });

      recommendation = aiResponse.content;
    } catch (aiError) {
      logger.warn('LLM comparison failed, saving without recommendation', {
        error: aiError instanceof Error ? aiError.message : 'Unknown',
      });
    }

    // 4. Save the comparison
    const comparisonRepo = AppDataSource.getRepository(PortfolioComparison);
    const comparison = comparisonRepo.create({
      workspaceId,
      userId,
      name: `Comparison: ${projects.map((p) => p.name).join(' vs ')}`,
      projectIds,
      reportIds: reports.map((r) => r.id),
      recommendation,
    });

    await comparisonRepo.save(comparison);

    // 5. Return the full comparison
    res.status(201).json({
      id: comparison.id,
      name: comparison.name,
      projects: reports.map((report) => {
        const project = projectMap.get(report.projectId);
        return {
          projectId: report.projectId,
          projectName: project?.name,
          reportId: report.id,
          overallScore: report.overallScore,
          overallLabel: report.overallLabel,
          scores: report.scores,
          evidenceCount: report.evidenceStats?.totalResults || 0,
        };
      }),
      recommendation,
      shareToken: comparison.shareToken,
      createdAt: comparison.createdAt,
    });
  } catch (error) {
    logger.error('Failed to create portfolio comparison', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to create portfolio comparison' });
  }
});

// ── Export Comparison ─────────────────────────────────────────────────────────

/**
 * GET /api/portfolio/comparisons/:comparisonId/export?format=pdf|html
 * Export a comparison as printable HTML or PDF.
 */
router.get('/comparisons/:comparisonId/export', validateUUID('comparisonId'), exportLimiter, async (req: Request, res: Response) => {
  try {
    const { comparisonId } = req.params;
    const format = (req.query.format as string) || 'html';

    const comparisonRepo = AppDataSource.getRepository(PortfolioComparison);
    const comparison = await comparisonRepo.findOne({ where: { id: comparisonId } });

    if (!comparison) {
      return res.status(404).json({ error: 'Comparison not found' });
    }

    // Load the referenced validation reports
    const reportRepo = AppDataSource.getRepository(ValidationReport);
    const reports = await reportRepo.find({
      where: comparison.reportIds.map((id) => ({ id })),
      relations: ['evidenceItems'],
    });

    // Load associated projects for names
    const projectRepo = AppDataSource.getRepository(Project);
    const projects = await projectRepo.find({
      where: comparison.projectIds.map((id) => ({ id })),
    });
    const projectMap = new Map(projects.map((p) => [p.id, p]));

    const html = generateComparisonHtml(comparison, reports, projectMap);

    if (format === 'pdf') {
      try {
        const { PDFService } = await import('../services/PDFService');
        const pdfBuffer = await PDFService.generateReportPDF(html, 'landscape');
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="comparison-${comparisonId}.pdf"`);
        return res.send(pdfBuffer);
      } catch (pdfErr) {
        logger.warn('PDF generation failed, falling back to HTML', {
          error: pdfErr instanceof Error ? pdfErr.message : 'Unknown',
        });
        // Fall through to HTML
      }
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `inline; filename="comparison-${comparisonId}.html"`);
    return res.send(html);
  } catch (error) {
    logger.error('Failed to export comparison', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to export comparison' });
  }
});

// ── Share Comparison ──────────────────────────────────────────────────────────

/**
 * POST /api/portfolio/comparisons/:comparisonId/share
 * Generate a shareable link for a comparison.
 */
router.post('/comparisons/:comparisonId/share', validateUUID('comparisonId'), exportLimiter, async (req: Request, res: Response) => {
  try {
    const { comparisonId } = req.params;

    const comparisonRepo = AppDataSource.getRepository(PortfolioComparison);
    const comparison = await comparisonRepo.findOne({ where: { id: comparisonId } });

    if (!comparison) {
      return res.status(404).json({ error: 'Comparison not found' });
    }

    // Reuse existing share token if one exists
    const shareToken = comparison.shareToken || crypto.randomUUID();
    if (!comparison.shareToken) {
      await comparisonRepo.update(comparisonId, { shareToken });
    }

    const baseUrl = process.env.FRONTEND_URL || 'https://app.emotix.co';
    res.status(201).json({
      shareToken,
      shareUrl: `${baseUrl}/share/comparison/${shareToken}`,
    });
  } catch (error) {
    logger.error('Failed to generate comparison share link', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to generate share link' });
  }
});

// ── List Comparisons ──────────────────────────────────────────────────────────

/**
 * GET /api/portfolio/workspaces/:workspaceId/comparisons
 * List all comparisons in a workspace.
 */
router.get('/workspaces/:workspaceId/comparisons', validateUUID('workspaceId'), async (req: Request, res: Response) => {
  try {
    const { workspaceId } = req.params;
    const limit = parseInt(req.query.limit as string) || 20;
    const offset = parseInt(req.query.offset as string) || 0;

    const comparisonRepo = AppDataSource.getRepository(PortfolioComparison);
    const [comparisons, total] = await comparisonRepo.findAndCount({
      where: { workspaceId },
      order: { createdAt: 'DESC' },
      skip: offset,
      take: limit,
    });

    res.json({ comparisons, total, limit, offset });
  } catch (error) {
    logger.error('Failed to list comparisons', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to list comparisons' });
  }
});

// ── HTML Generator ────────────────────────────────────────────────────────────

/**
 * Generate a self-contained HTML document for a portfolio comparison.
 * Side-by-side layout with dimension scores, evidence stats, and recommendation.
 */
function generateComparisonHtml(
  comparison: PortfolioComparison,
  reports: ValidationReport[],
  projectMap: Map<string, Project>,
): string {
  const reportsByProject = new Map(reports.map((r) => [r.projectId, r]));

  function scoreColor(score: number): string {
    if (score <= 3) return '#ef4444';
    if (score <= 5) return '#f59e0b';
    if (score <= 7) return '#3b82f6';
    return '#22c55e';
  }

  function scoreBadge(score: number | null, label: string | null): string {
    if (score == null) return '<span style="color:#9ca3af">N/A</span>';
    return `<span style="display:inline-block;padding:4px 12px;border-radius:20px;background:${scoreColor(score)};color:#fff;font-weight:600;font-size:14px">${score}/10 ${label || ''}</span>`;
  }

  const dimensionLabels: Record<string, string> = {
    demandStrength: 'Demand Strength',
    competitionDensity: 'Competition Density',
    willingnessToPay: 'Willingness to Pay',
    marketTiming: 'Market Timing',
    accessibility: 'Accessibility',
  };

  const colWidth = Math.floor(100 / comparison.projectIds.length);

  const projectColumns = comparison.projectIds
    .map((pid) => {
      const project = projectMap.get(pid);
      const report = reportsByProject.get(pid);
      if (!project || !report) return '';

      const dimensionRows = report.scores
        ? Object.entries(dimensionLabels)
            .map(([key, label]) => {
              const dim = (report.scores as any)?.[key];
              if (!dim) return '';
              return `<tr><td style="padding:6px 0;color:#6b7280">${label}</td><td style="padding:6px 0;text-align:right;font-weight:600;color:${scoreColor(dim.score)}">${dim.score}/10</td></tr>`;
            })
            .join('')
        : '<tr><td colspan="2" style="color:#9ca3af">No dimension scores</td></tr>';

      return `
        <td style="width:${colWidth}%;vertical-align:top;padding:16px;border:1px solid #e5e7eb;border-radius:8px">
          <h3 style="margin:0 0 8px 0;font-size:18px;color:#111827">${project.name}</h3>
          <div style="margin-bottom:16px">${scoreBadge(report.overallScore, report.overallLabel)}</div>
          <table style="width:100%;border-collapse:collapse;font-size:13px">
            ${dimensionRows}
          </table>
          <div style="margin-top:12px;font-size:12px;color:#9ca3af">
            ${report.evidenceStats?.totalResults || 0} evidence items |
            ${report.evidenceStats?.sourcesWithResults || 0} sources
          </div>
        </td>`;
    })
    .join('<td style="width:16px"></td>');

  const recommendationHtml = comparison.recommendation
    ? `<div style="margin-top:32px;padding:20px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px">
        <h3 style="margin:0 0 12px 0;color:#166534">Recommendation</h3>
        <div style="white-space:pre-wrap;color:#374151;line-height:1.6;font-size:14px">${comparison.recommendation}</div>
      </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${comparison.name}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 40px; background: #fff; color: #111827; }
    @media print { body { padding: 20px; } }
  </style>
</head>
<body>
  <h1 style="font-size:24px;margin:0 0 8px 0">${comparison.name}</h1>
  <p style="color:#6b7280;margin:0 0 24px 0">Generated ${new Date(comparison.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p>

  <table style="width:100%;border-collapse:separate;border-spacing:8px 0">
    <tr>${projectColumns}</tr>
  </table>

  ${recommendationHtml}

  <div style="margin-top:40px;text-align:center;color:#9ca3af;font-size:12px">
    Generated by Emotix &mdash; AI-powered startup validation
  </div>
</body>
</html>`;
}

export default router;
