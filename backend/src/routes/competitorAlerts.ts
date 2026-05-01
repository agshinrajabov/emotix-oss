import { Router, Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/auth';
import { competitorAlertService } from '../services/CompetitorAlertService';
import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';
import { logger } from '../config/logger';

const router = Router();
router.use(authenticate);

/**
 * Verify user owns the project via workspace ownership.
 */
async function verifyProjectOwnership(projectId: string, userId: string): Promise<boolean> {
  const project = await AppDataSource.getRepository(Project).findOne({
    where: { id: projectId },
    relations: ['workspace'],
  });
  return !!project && (project.workspace as any)?.ownerId === userId;
}

/**
 * GET /api/projects/:projectId/competitor-alerts
 */
router.get('/projects/:projectId/competitor-alerts', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { projectId } = req.params;
    const userId = req.userId!;

    if (!(await verifyProjectOwnership(projectId, userId))) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const { status, significance, limit, offset } = req.query;
    const result = await competitorAlertService.getAlerts(projectId, {
      status: status as string,
      significance: significance as string,
      limit: limit ? parseInt(limit as string) : undefined,
      offset: offset ? parseInt(offset as string) : undefined,
    });

    res.json(result);
  } catch (error) {
    logger.error('Failed to fetch competitor alerts', {
      projectId: req.params.projectId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to fetch competitor alerts' });
  }
});

/**
 * PATCH /api/competitor-alerts/:alertId/status
 */
router.patch('/competitor-alerts/:alertId/status', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { alertId } = req.params;
    const userId = req.userId!;
    const { status } = req.body;

    if (!status || !['viewed', 'acknowledged', 'dismissed'].includes(status)) {
      res.status(400).json({ error: 'Invalid status. Must be viewed, acknowledged, or dismissed.' });
      return;
    }

    // Verify ownership through alert's project
    const projectId = await competitorAlertService.getAlertProjectId(alertId);
    if (!projectId) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }
    if (!(await verifyProjectOwnership(projectId, userId))) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const alert = await competitorAlertService.updateAlertStatus(alertId, status);
    res.json(alert);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown';
    if (message.includes('Invalid status transition')) {
      res.status(400).json({ error: message });
      return;
    }
    logger.error('Failed to update alert status', {
      alertId: req.params.alertId,
      error: message,
    });
    res.status(500).json({ error: 'Failed to update alert status' });
  }
});

/**
 * POST /api/projects/:projectId/monitor-competitors
 * Triggers a manual monitoring cycle.
 */
router.post('/projects/:projectId/monitor-competitors', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { projectId } = req.params;
    const userId = req.userId!;

    if (!(await verifyProjectOwnership(projectId, userId))) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Run monitoring cycle (synchronous for now — could be queued via Bull for large-scale)
    const alerts = await competitorAlertService.runMonitoringCycle(projectId);

    res.json({
      message: `Monitoring complete. ${alerts.length} new alert(s) detected.`,
      newAlerts: alerts.length,
      alerts,
    });
  } catch (error) {
    logger.error('Failed to run competitor monitoring', {
      projectId: req.params.projectId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to run competitor monitoring' });
  }
});

export default router;
