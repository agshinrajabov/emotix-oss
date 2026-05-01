import { Router, Response } from 'express';
import { AppDataSource } from '../config/database';
import { ResearchSource } from '../models/ResearchSource';
import { Task } from '../models/Task';
import { Project } from '../models/Project';
import { authenticate, AuthRequest } from '../middleware/auth';
import { logger } from '../config/logger';

const router = Router();

/**
 * GET /api/research-sources/task/:taskId
 * Get all research sources for a specific task
 */
router.get('/task/:taskId', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { taskId } = req.params;
    const userId = req.userId;

    // Verify user has access to this task
    const taskRepo = AppDataSource.getRepository(Task);
    const task = await taskRepo.findOne({
      where: { id: taskId },
      relations: ['project', 'project.workspace', 'project.workspace.owner'],
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    if (task.project.workspace.owner.id !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // 🔥 FIX: Fetch research sources from this task AND its subtasks
    const sourceRepo = AppDataSource.getRepository(ResearchSource);
    
    // Get all subtasks of this task
    const subtasks = await taskRepo.find({
      where: { parentTaskId: taskId },
      select: ['id'],
    });
    
    // Include main task + all subtask IDs
    const taskIds = [taskId, ...subtasks.map(st => st.id)];
    
    logger.info(`Fetching research sources`, { 
      taskId, 
      subtaskCount: subtasks.length, 
      totalTaskIds: taskIds.length 
    });
    
    const sources = await sourceRepo
      .createQueryBuilder('source')
      .leftJoinAndSelect('source.agent', 'agent')
      .leftJoinAndSelect('source.task', 'task')
      .where('source.taskId IN (:...taskIds)', { taskIds })
      .orderBy('source.accessedAt', 'DESC')
      .getMany();

    logger.info(`Fetched ${sources.length} research sources for task ${taskId} (including ${subtasks.length} subtasks)`);

    res.json({
      data: sources,
      count: sources.length,
    });
  } catch (error) {
    logger.error('Failed to fetch task research sources:', error);
    res.status(500).json({
      error: 'Failed to fetch research sources',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/research-sources/project/:projectId
 * Get all research sources for a specific project
 */
router.get('/project/:projectId', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { projectId } = req.params;
    const userId = req.userId;

    // Verify user has access to this project
    const projectRepo = AppDataSource.getRepository(Project);
    const project = await projectRepo.findOne({
      where: { id: projectId },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    if (project.workspace.owner.id !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Fetch research sources
    const sourceRepo = AppDataSource.getRepository(ResearchSource);
    const sources = await sourceRepo.find({
      where: { projectId },
      relations: ['agent', 'task'],
      order: { accessedAt: 'DESC' },
    });

    logger.info(`Fetched ${sources.length} research sources for project ${projectId}`);

    res.json({
      data: sources,
      count: sources.length,
    });
  } catch (error) {
    logger.error('Failed to fetch project research sources:', error);
    res.status(500).json({
      error: 'Failed to fetch research sources',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/research-sources/:sourceId
 * Get a specific research source by ID
 */
router.get('/:sourceId', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { sourceId } = req.params;
    const userId = req.userId;

    const sourceRepo = AppDataSource.getRepository(ResearchSource);
    const source = await sourceRepo.findOne({
      where: { id: sourceId },
      relations: ['agent', 'task', 'task.project', 'task.project.workspace', 'task.project.workspace.owner'],
    });

    if (!source) {
      res.status(404).json({ error: 'Research source not found' });
      return;
    }

    // Check access permissions via task -> project -> workspace -> owner
    if (!source.task || !source.task.project || !source.task.project.workspace || 
        source.task.project.workspace.owner.id !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    res.json({ data: source });
  } catch (error) {
    logger.error('Failed to fetch research source:', error);
    res.status(500).json({
      error: 'Failed to fetch research source',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/research-sources/workspace/:workspaceId
 * Get all research sources for a workspace (across all projects)
 */
router.get('/workspace/:workspaceId', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { workspaceId } = req.params;
    const userId = req.userId;
    const { limit = 50, offset = 0 } = req.query;

    // Verify user has access to this workspace
    const sourceRepo = AppDataSource.getRepository(ResearchSource);
    const [sources, total] = await sourceRepo
      .createQueryBuilder('source')
      .leftJoinAndSelect('source.agent', 'agent')
      .leftJoinAndSelect('source.task', 'task')
      .leftJoinAndSelect('source.project', 'project')
      .leftJoinAndSelect('project.workspace', 'workspace')
      .leftJoinAndSelect('workspace.owner', 'owner')
      .where('workspace.id = :workspaceId', { workspaceId })
      .andWhere('owner.id = :userId', { userId })
      .orderBy('source.accessedAt', 'DESC')
      .skip(Number(offset))
      .take(Number(limit))
      .getManyAndCount();

    logger.info(`Fetched ${sources.length} research sources for workspace ${workspaceId}`);

    res.json({
      data: sources,
      count: sources.length,
      total,
      limit: Number(limit),
      offset: Number(offset),
    });
  } catch (error) {
    logger.error('Failed to fetch workspace research sources:', error);
    res.status(500).json({
      error: 'Failed to fetch research sources',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * DELETE /api/research-sources/cleanup-fake
 * 🧹 CLEANUP: Remove fake/test research sources from database
 * This removes sources with URLs like:
 * - api.example.com
 * - link-to-wireframe-*
 * - link-to-journey-map
 * - localhost
 * - 127.0.0.1
 */
router.delete('/cleanup-fake', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId;

    logger.info('🧹 Starting fake research sources cleanup', { userId });

    const sourceRepo = AppDataSource.getRepository(ResearchSource);
    
    // Find all sources with fake/test URLs
    const fakeSources = await sourceRepo
      .createQueryBuilder('source')
      .leftJoinAndSelect('source.task', 'task')
      .leftJoinAndSelect('task.project', 'project')
      .leftJoinAndSelect('project.workspace', 'workspace')
      .where('workspace.ownerId = :userId', { userId })
      .andWhere(
        `(source.url LIKE '%api.example.com%' 
          OR source.url LIKE '%link-to-wireframe%' 
          OR source.url LIKE '%link-to-journey-map%' 
          OR source.url LIKE '%example.com%'
          OR source.url LIKE '%localhost%'
          OR source.url LIKE '%127.0.0.1%'
        )`
      )
      .getMany();

    if (fakeSources.length === 0) {
      logger.info('✅ No fake research sources found');
      res.json({
        success: true,
        message: 'No fake sources found',
        deletedCount: 0,
      });
      return;
    }

    // Delete fake sources
    await sourceRepo.remove(fakeSources);

    logger.info(`🗑️ Deleted ${fakeSources.length} fake research sources`, {
      userId,
      deletedUrls: fakeSources.map(s => s.url).slice(0, 10), // Log first 10
    });

    res.json({
      success: true,
      message: `Deleted ${fakeSources.length} fake research source(s)`,
      deletedCount: fakeSources.length,
    });
  } catch (error) {
    logger.error('Failed to cleanup fake research sources:', error);
    res.status(500).json({
      error: 'Failed to cleanup fake sources',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;

