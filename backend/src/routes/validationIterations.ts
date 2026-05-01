import { Router, Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/auth';
import { validationIterationService } from '../services/ValidationIterationService';
import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';
import { ValidationIteration } from '../models/ValidationIteration';
import { logger } from '../config/logger';

const router = Router();
router.use(authenticate);

async function verifyProjectOwnership(projectId: string, userId: string): Promise<Project | null> {
  const project = await AppDataSource.getRepository(Project).findOne({
    where: { id: projectId },
    relations: ['workspace'],
  });
  if (!project || (project.workspace as any)?.ownerId !== userId) return null;
  return project;
}

/**
 * GET /api/projects/:projectId/iterations
 */
router.get('/projects/:projectId/iterations', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { projectId } = req.params;
    if (!(await verifyProjectOwnership(projectId, req.userId!))) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const iterations = await validationIterationService.getIterations(projectId);
    res.json({ iterations });
  } catch (error) {
    logger.error('Failed to fetch iterations', {
      projectId: req.params.projectId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to fetch iterations' });
  }
});

/**
 * POST /api/projects/:projectId/re-validate
 */
router.post('/projects/:projectId/re-validate', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { projectId } = req.params;
    const userId = req.userId!;

    const project = await verifyProjectOwnership(projectId, userId);
    if (!project) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const { ideaDescription } = req.body;
    if (!ideaDescription || typeof ideaDescription !== 'string' || ideaDescription.length < 10 || ideaDescription.length > 5000) {
      res.status(400).json({ error: 'ideaDescription must be 10-5000 characters' });
      return;
    }

    // Check credits
    const { CreditService } = await import('../services/CreditService');
    const hasCredits = await CreditService.hasEnoughCredits(userId, 10);
    if (!hasCredits) {
      res.status(402).json({ error: 'Insufficient credits for re-validation' });
      return;
    }

    // Verify at least 1 completed iteration exists
    const iterations = await validationIterationService.getIterations(projectId);
    const hasCompleted = iterations.some(i => i.status === 'completed');
    if (!hasCompleted) {
      // Try to create retroactive iteration 1
      if (project.description) {
        await validationIterationService.ensureInitialIteration(projectId, project.description);
      } else {
        res.status(400).json({ error: 'No completed validation found. Run a validation first.' });
        return;
      }
    }

    // Check no running iteration
    const hasRunning = iterations.some(i => i.status === 'running');
    if (hasRunning) {
      res.status(409).json({ error: 'A validation is already in progress' });
      return;
    }

    // Create new iteration
    const iteration = await validationIterationService.createIteration(projectId, ideaDescription);

    // Update project description
    const projectRepo = AppDataSource.getRepository(Project);
    await projectRepo.update(projectId, { description: ideaDescription });

    // Trigger validation workflow
    const { workflowExecutionService } = await import('../services/WorkflowExecutionService');
    const execution = await workflowExecutionService.startWorkflowFromAgents(projectId, userId);

    // Store iteration reference in execution metadata
    if (execution) {
      execution.context = {
        ...execution.context,
        variables: {
          ...execution.context?.variables,
          validationIterationId: iteration.id,
        },
      };
      const execRepo = AppDataSource.getRepository((await import('../models/WorkflowExecution')).WorkflowExecution);
      await execRepo.save(execution);
    }

    logger.info('Re-validation started', {
      projectId,
      iterationId: iteration.id,
      iterationNumber: iteration.iterationNumber,
    });

    res.status(202).json({
      iterationId: iteration.id,
      iterationNumber: iteration.iterationNumber,
      executionId: execution?.id,
      message: 'Re-validation started',
    });
  } catch (error) {
    logger.error('Failed to start re-validation', {
      projectId: req.params.projectId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to start re-validation' });
  }
});

/**
 * GET /api/projects/:projectId/iterations/compare
 */
router.get('/projects/:projectId/iterations/compare', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { projectId } = req.params;
    if (!(await verifyProjectOwnership(projectId, req.userId!))) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const a = parseInt(req.query.a as string);
    const b = parseInt(req.query.b as string);
    if (isNaN(a) || isNaN(b)) {
      res.status(400).json({ error: 'Query params a and b (iteration numbers) are required' });
      return;
    }

    const comparison = await validationIterationService.compareIterations(projectId, a, b);
    res.json(comparison);
  } catch (error) {
    logger.error('Failed to compare iterations', {
      projectId: req.params.projectId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to compare iterations' });
  }
});

export default router;
