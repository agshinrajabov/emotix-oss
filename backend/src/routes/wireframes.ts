import { Router, Response, NextFunction } from 'express';
import { authenticate as auth, AuthRequest } from '../middleware/auth';
import { WireframeService } from '../services/WireframeService';
import { AppDataSource } from '../config/database';
import { Task } from '../models/Task';
import { Project } from '../models/Project';
import { logger } from '../config/logger';
import { Wireframe } from '../models/Wireframe';

const router = Router();

/**
 * Get wireframes for a task
 * GET /api/wireframes/task/:taskId
 */
router.get('/task/:taskId', auth, async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { taskId } = req.params;

    // Verify task exists and user has access
    const taskRepo = AppDataSource.getRepository(Task);
    const task = await taskRepo.findOne({
      where: { id: taskId },
      relations: ['project', 'project.workspace', 'project.workspace.owner'],
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    if (task.project?.workspace?.owner?.id !== req.user?.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const wireframes = await WireframeService.getByTask(taskId);

    res.json({ data: wireframes });
  } catch (error) {
    logger.error('Failed to get task wireframes', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    next(error);
  }
});

/**
 * Get wireframes for a project
 * GET /api/wireframes/project/:projectId
 */
router.get('/project/:projectId', auth, async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { projectId } = req.params;

    // Verify project exists and user has access
    const projectRepo = AppDataSource.getRepository(Project);
    const project = await projectRepo.findOne({
      where: { id: projectId },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    if (project.workspace?.owner?.id !== req.user?.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const wireframes = await WireframeService.getByProject(projectId);

    res.json({ data: wireframes });
  } catch (error) {
    logger.error('Failed to get project wireframes', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    next(error);
  }
});

/**
 * Mark wireframe as copied to Figma
 * PATCH /api/wireframes/:wireframeId/copy
 */
router.patch('/:wireframeId/copy', auth, async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { wireframeId } = req.params;

    // Verify wireframe exists and user has access
    const wireframeRepo = AppDataSource.getRepository(Wireframe);
    const wireframe = await wireframeRepo.findOne({
      where: { id: wireframeId },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!wireframe) {
      res.status(404).json({ error: 'Wireframe not found' });
      return;
    }

    if (wireframe.workspace?.owner?.id !== req.user?.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    await WireframeService.markAsCopied(wireframeId);

    res.json({ message: 'Wireframe marked as copied' });
  } catch (error) {
    logger.error('Failed to mark wireframe as copied', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    next(error);
  }
});

/**
 * Delete wireframe
 * DELETE /api/wireframes/:wireframeId
 */
router.delete('/:wireframeId', auth, async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { wireframeId } = req.params;

    const wireframeRepo = AppDataSource.getRepository(Wireframe);
    const wireframe = await wireframeRepo.findOne({
      where: { id: wireframeId },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!wireframe) {
      res.status(404).json({ error: 'Wireframe not found' });
      return;
    }

    if (wireframe.workspace?.owner?.id !== req.user?.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    await wireframeRepo.remove(wireframe);

    logger.info('🗑️ Wireframe deleted', {
      wireframeId,
      userId: req.user?.id,
    });

    res.json({ success: true, message: 'Wireframe deleted successfully' });
  } catch (error) {
    logger.error('Failed to delete wireframe', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    next(error);
  }
});

export { router as wireframeRoutes };

