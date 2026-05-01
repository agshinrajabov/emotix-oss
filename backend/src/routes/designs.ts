import { Router, Response, NextFunction } from 'express';
import { authenticate as auth, AuthRequest } from '../middleware/auth';
import { DesignGeneratorService } from '../services/DesignGeneratorService';
import { AppDataSource } from '../config/database';
import { Task } from '../models/Task';
import { Project } from '../models/Project';
import { UIDesign } from '../models/UIDesign';
import { logger } from '../config/logger';

const router = Router();

/**
 * Get UI designs for a task
 * GET /api/designs/task/:taskId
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

    const designs = await DesignGeneratorService.getByTask(taskId);

    res.json({ data: designs });
  } catch (error) {
    logger.error('Failed to get task UI designs', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    next(error);
  }
});

/**
 * Get UI designs for a project
 * GET /api/designs/project/:projectId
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

    const designs = await DesignGeneratorService.getByProject(projectId);

    res.json({ data: designs });
  } catch (error) {
    logger.error('Failed to get project UI designs', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    next(error);
  }
});

/**
 * Get UI designs for a workspace
 * GET /api/designs/workspace/:workspaceId
 */
router.get('/workspace/:workspaceId', auth, async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { workspaceId } = req.params;

    const designRepo = AppDataSource.getRepository(UIDesign);
    const designs = await designRepo.find({
      where: { workspace: { id: workspaceId } },
      relations: ['agent', 'task', 'project'],
      order: { createdAt: 'DESC' },
    });

    res.json({ data: designs });
  } catch (error) {
    logger.error('Failed to get workspace UI designs', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    next(error);
  }
});

/**
 * Get single UI design
 * GET /api/designs/:designId
 */
router.get('/:designId', auth, async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { designId } = req.params;

    const designRepo = AppDataSource.getRepository(UIDesign);
    const design = await designRepo.findOne({
      where: { id: designId },
      relations: ['agent', 'task', 'project', 'workspace', 'workspace.owner'],
    });

    if (!design) {
      res.status(404).json({ error: 'UI Design not found' });
      return;
    }

    if (design.workspace?.owner?.id !== req.user?.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    res.json({ data: design });
  } catch (error) {
    logger.error('Failed to get UI design', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    next(error);
  }
});

/**
 * Mark UI design as copied to Figma
 * PATCH /api/designs/:designId/copy
 */
router.patch('/:designId/copy', auth, async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { designId } = req.params;

    const designRepo = AppDataSource.getRepository(UIDesign);
    const design = await designRepo.findOne({
      where: { id: designId },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!design) {
      res.status(404).json({ error: 'UI Design not found' });
      return;
    }

    if (design.workspace?.owner?.id !== req.user?.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    await DesignGeneratorService.markAsCopied(designId);

    res.json({ message: 'UI Design marked as copied' });
  } catch (error) {
    logger.error('Failed to mark UI design as copied', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    next(error);
  }
});

/**
 * Get available design styles
 * GET /api/designs/styles
 */
router.get('/meta/styles', async (_req, res: Response): Promise<void> => {
  try {
    const styles = DesignGeneratorService.getAvailableStyles();
    res.json({ data: styles });
  } catch (error) {
    logger.error('Failed to get design styles', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to get design styles' });
  }
});

/**
 * Delete UI design
 * DELETE /api/designs/:designId
 */
router.delete('/:designId', auth, async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { designId } = req.params;

    const designRepo = AppDataSource.getRepository(UIDesign);
    const design = await designRepo.findOne({
      where: { id: designId },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!design) {
      res.status(404).json({ error: 'UI Design not found' });
      return;
    }

    if (design.workspace?.owner?.id !== req.user?.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    await designRepo.remove(design);

    logger.info('🗑️ UI Design deleted', {
      designId,
      userId: req.user?.id,
    });

    res.json({ success: true, message: 'UI Design deleted successfully' });
  } catch (error) {
    logger.error('Failed to delete UI design', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    next(error);
  }
});

export { router as designRoutes };

