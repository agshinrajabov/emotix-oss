import { Router, Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/auth';
import { interviewGuideService } from '../services/InterviewGuideService';
import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';
import { InterviewGuide } from '../models/InterviewGuide';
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
 * POST /api/projects/:projectId/interview-guides
 */
router.post('/projects/:projectId/interview-guides', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { projectId } = req.params;
    const userId = req.userId!;

    const project = await verifyProjectOwnership(projectId, userId);
    if (!project) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Check credits
    const { CreditService } = await import('../services/CreditService');
    const hasCredits = await CreditService.hasEnoughCredits(userId, 3);
    if (!hasCredits) {
      res.status(402).json({ error: 'Insufficient credits' });
      return;
    }

    const { personaDeliverableId, interviewType } = req.body || {};

    const guide = await interviewGuideService.generateGuide(projectId, {
      personaDeliverableId,
      interviewType,
    });

    res.status(201).json({
      guide,
      message: `Interview guide generated with ${guide.questions.length} questions`,
    });
  } catch (error) {
    logger.error('Failed to generate interview guide', {
      projectId: req.params.projectId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to generate interview guide' });
  }
});

/**
 * GET /api/interview-guides/:guideId
 */
router.get('/interview-guides/:guideId', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { guideId } = req.params;
    const guide = await interviewGuideService.getGuide(guideId);

    if (!guide) {
      res.status(404).json({ error: 'Guide not found' });
      return;
    }

    // Verify ownership
    if (!(await verifyProjectOwnership(guide.projectId, req.userId!))) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    res.json({ guide });
  } catch (error) {
    logger.error('Failed to fetch interview guide', {
      guideId: req.params.guideId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to fetch interview guide' });
  }
});

/**
 * GET /api/projects/:projectId/interview-guides
 */
router.get('/projects/:projectId/interview-guides', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { projectId } = req.params;
    if (!(await verifyProjectOwnership(projectId, req.userId!))) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const { status } = req.query;
    const guides = await interviewGuideService.listGuides(projectId, {
      status: status as string,
    });

    res.json({ guides });
  } catch (error) {
    logger.error('Failed to list interview guides', {
      projectId: req.params.projectId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to list interview guides' });
  }
});

export default router;
