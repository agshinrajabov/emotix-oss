import { Router, Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/auth';
import { pitchDeckContextMapper } from '../services/PitchDeckContextMapper';
import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { Deliverable } from '../models/Deliverable';
import { queueAgentTask } from '../queue/worker';
import { logger } from '../config/logger';

const router = Router();
router.use(authenticate);

/**
 * Verify user owns the project via workspace ownership.
 */
async function verifyProjectOwnership(projectId: string, userId: string): Promise<Project | null> {
  const project = await AppDataSource.getRepository(Project).findOne({
    where: { id: projectId },
    relations: ['workspace'],
  });
  if (!project || (project.workspace as any)?.ownerId !== userId) return null;
  return project;
}

/**
 * Check if project has a completed validation.
 */
async function hasCompletedValidation(projectId: string): Promise<boolean> {
  const count = await AppDataSource.getRepository(Deliverable)
    .createQueryBuilder('d')
    .innerJoin(Task, 't', 't.id = d.taskId')
    .where('t.projectId = :projectId', { projectId })
    .andWhere('t.status = :status', { status: 'completed' })
    .getCount();
  return count > 0;
}

/**
 * POST /api/projects/:projectId/generate-pitch-deck
 */
router.post('/projects/:projectId/generate-pitch-deck', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { projectId } = req.params;
    const userId = req.userId!;

    const project = await verifyProjectOwnership(projectId, userId);
    if (!project) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Check completed validation exists
    if (!(await hasCompletedValidation(projectId))) {
      res.status(400).json({ error: 'No completed validation found. Run a validation first.' });
      return;
    }

    // Check credits
    const { CreditService } = await import('../services/CreditService');
    const hasCredits = await CreditService.hasEnoughCredits(userId, 5);
    if (!hasCredits) {
      res.status(402).json({ error: 'Insufficient credits' });
      return;
    }

    // Extract context from deliverables
    const { args, estimatedFields, contextUsed } = await pitchDeckContextMapper.extractPitchDeckArgs(projectId);

    // Thin data warning (EC-005)
    const isThinData = estimatedFields.length >= 3;

    // Find or create an agent for pitch deck generation
    const { Agent } = await import('../models/Agent');
    const agentRepo = AppDataSource.getRepository(Agent);
    let agent = await agentRepo.findOne({
      where: { workspace: { id: (project.workspace as any)?.id }, role: 'product_manager' },
    });
    if (!agent) {
      agent = await agentRepo.findOne({
        where: { workspace: { id: (project.workspace as any)?.id } },
      });
    }
    if (!agent) {
      res.status(400).json({ error: 'No agent available. Create a workspace agent first.' });
      return;
    }

    // Create task for pitch deck generation
    const taskRepo = AppDataSource.getRepository(Task);
    const task = taskRepo.create({
      title: `Generate Pitch Deck for ${project.name}`,
      description: `Create an investor pitch deck using validation data. Context: ${JSON.stringify(args)}`,
      status: 'pending' as any,
      priority: 'high',
      project: { id: projectId },
      assignedTo: agent,
      metadata: {
        toolOverride: 'create_pitch_deck',
        pitchDeckArgs: args,
      } as any,
    });
    await taskRepo.save(task);

    // Queue for processing
    await queueAgentTask({
      agentId: agent.id,
      taskId: task.id,
      task: task as any,
      workspaceId: (project.workspace as any)?.id,
      projectId,
    });

    logger.info('Pitch deck generation queued', { projectId, taskId: task.id });

    res.status(202).json({
      taskId: task.id,
      message: isThinData
        ? 'Pitch deck generation started. Note: some data fields are estimated due to limited validation data.'
        : 'Pitch deck generation started.',
      contextUsed,
      estimatedFields,
      isThinData,
    });
  } catch (error) {
    logger.error('Failed to generate pitch deck', {
      projectId: req.params.projectId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to start pitch deck generation' });
  }
});

export default router;
