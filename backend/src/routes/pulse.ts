/**
 * Pulse Routes
 * 
 * API endpoints for Project Pulse (Weekly AI Check-in) feature
 */

import { Router, Request, Response } from 'express';
import { authMiddleware } from '../middleware/auth';
import { PulseGeneratorService } from '../services/PulseGeneratorService';
import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';
import { ProjectPulse } from '../models/ProjectPulse';
import { logger } from '../config/logger';

const router = Router();
const pulseService = new PulseGeneratorService();

/**
 * Verify the requesting user owns the project (via workspace ownership)
 */
async function verifyProjectAccess(projectId: string, userId: string): Promise<Project | null> {
  const project = await AppDataSource.getRepository(Project).findOne({
    where: { id: projectId },
    relations: ['workspace', 'workspace.owner'],
  });
  if (!project || project.workspace?.owner?.id !== userId) return null;
  return project;
}

/**
 * GET /api/projects/:projectId/pulse
 * Get the latest pulse for a project
 */
router.get(
  '/projects/:projectId/pulse',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params;
      const userId = (req as any).user?.id || (req as any).userId;

      const project = await verifyProjectAccess(projectId, userId);
      if (!project) {
        return res.status(403).json({ error: 'Access denied' });
      }

      const pulse = await pulseService.getLatestPulse(projectId);

      if (!pulse) {
        return res.status(404).json({
          error: 'No pulse found for this project',
          message: 'Pulses are generated weekly. Check back later.',
        });
      }

      // Mark as viewed
      await pulseService.markAsViewed(pulse.id);

      res.json(pulse);
    } catch (error) {
      logger.error('Failed to get pulse', {
        projectId: req.params.projectId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      res.status(500).json({ error: 'Failed to get pulse' });
    }
  }
);

/**
 * GET /api/projects/:projectId/pulse/history
 * Get pulse history for a project
 */
router.get(
  '/projects/:projectId/pulse/history',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params;
      const userId = (req as any).user?.id || (req as any).userId;

      const project = await verifyProjectAccess(projectId, userId);
      if (!project) {
        return res.status(403).json({ error: 'Access denied' });
      }

      const limit = parseInt(req.query.limit as string) || 12;

      const [pulses, total] = await Promise.all([
        pulseService.getPulseHistory(projectId, limit),
        pulseService.getPulseCount(projectId),
      ]);

      res.json({
        pulses,
        total,
        hasMore: total > limit,
      });
    } catch (error) {
      logger.error('Failed to get pulse history', {
        projectId: req.params.projectId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      res.status(500).json({ error: 'Failed to get pulse history' });
    }
  }
);

/**
 * POST /api/projects/:projectId/pulse/generate
 * Manually trigger pulse generation (for testing or on-demand)
 */
router.post(
  '/projects/:projectId/pulse/generate',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params;
      const userId = (req as any).user?.id || (req as any).userId;

      const project = await verifyProjectAccess(projectId, userId);
      if (!project) {
        return res.status(403).json({ error: 'Access denied' });
      }

      const pulse = await pulseService.generateWeeklyPulse(projectId);

      res.json({
        success: true,
        pulse,
      });
    } catch (error) {
      logger.error('Failed to generate pulse', {
        projectId: req.params.projectId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      res.status(500).json({ error: 'Failed to generate pulse' });
    }
  }
);

/**
 * POST /api/pulse/:pulseId/tasks/:taskId/approve
 * Approve a suggested task (this will trigger execution and charge credits)
 */
router.post(
  '/pulse/:pulseId/tasks/:taskId/approve',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { pulseId, taskId } = req.params;
      const userId = (req as any).user?.id || (req as any).userId;

      // Verify ownership via pulse → project → workspace → owner
      const pulse = await AppDataSource.getRepository(ProjectPulse).findOne({
        where: { id: pulseId },
      });
      if (!pulse) {
        return res.status(404).json({ error: 'Pulse not found' });
      }
      const project = await verifyProjectAccess(pulse.projectId, userId);
      if (!project) {
        return res.status(403).json({ error: 'Access denied' });
      }

      const result = await pulseService.approveSuggestedTask(
        pulseId,
        taskId,
        userId
      );

      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      res.json({
        success: true,
        message: 'Task approved and queued for execution',
        taskId: result.taskId,
      });
    } catch (error) {
      logger.error('Failed to approve task', {
        pulseId: req.params.pulseId,
        taskId: req.params.taskId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      res.status(500).json({ error: 'Failed to approve task' });
    }
  }
);

/**
 * POST /api/pulse/:pulseId/tasks/:taskId/dismiss
 * Dismiss a suggested task
 */
router.post(
  '/pulse/:pulseId/tasks/:taskId/dismiss',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { pulseId, taskId } = req.params;
      const userId = (req as any).user?.id || (req as any).userId;

      // Verify ownership via pulse → project → workspace → owner
      const pulse = await AppDataSource.getRepository(ProjectPulse).findOne({
        where: { id: pulseId },
      });
      if (!pulse) {
        return res.status(404).json({ error: 'Pulse not found' });
      }
      const project = await verifyProjectAccess(pulse.projectId, userId);
      if (!project) {
        return res.status(403).json({ error: 'Access denied' });
      }

      const result = await pulseService.dismissSuggestedTask(pulseId, taskId);

      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      res.json({
        success: true,
        message: 'Task dismissed',
      });
    } catch (error) {
      logger.error('Failed to dismiss task', {
        pulseId: req.params.pulseId,
        taskId: req.params.taskId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      res.status(500).json({ error: 'Failed to dismiss task' });
    }
  }
);

export default router;
