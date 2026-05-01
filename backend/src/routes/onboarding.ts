import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import { AppDataSource } from '../config/database';
import { User } from '../models/User';
import { logger } from '../config/logger';

const router = Router();

/**
 * Get current user's onboarding state
 */
router.get('/state', authenticate, async (req: Request, res: Response): Promise<any> => {
  try {
    const userId = (req as any).userId;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({
      where: { id: userId },
      select: ['id', 'onboardingState'],
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Initialize onboarding state if not exists
    if (!user.onboardingState) {
      user.onboardingState = {
        completed: false,
        currentStep: 'agent', // Start with agent (workspace is created automatically)
        completedSteps: {
          workspace: true, // Workspace is auto-created, so mark as done
          agent: false,
          project: false,
        },
        skipped: false,
        startedAt: new Date(),
      };
      await userRepo.save(user);
    } else if (user.onboardingState.completedSteps.workspace === false) {
      // For existing users, mark workspace as completed (it's created automatically)
      user.onboardingState.completedSteps.workspace = true;
      if (user.onboardingState.currentStep === 'workspace') {
        user.onboardingState.currentStep = 'agent';
      }
      await userRepo.save(user);
    }

    res.json({ onboardingState: user.onboardingState });
  } catch (error) {
    logger.error('❌ Error fetching onboarding state', { error });
    res.status(500).json({ error: 'Failed to fetch onboarding state' });
  }
});

/**
 * Update onboarding state - mark step as complete
 */
router.post('/complete-step', authenticate, async (req: Request, res: Response): Promise<any> => {
  try {
    const userId = (req as any).userId;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { step } = req.body as { step: 'workspace' | 'agent' | 'project' };

    if (!['workspace', 'agent', 'project'].includes(step)) {
      return res.status(400).json({ error: 'Invalid step' });
    }

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Initialize if needed
    if (!user.onboardingState) {
      user.onboardingState = {
        completed: false,
        currentStep: 'agent', // Start with agent (workspace is auto-created)
        completedSteps: {
          workspace: true, // Workspace is auto-created
          agent: false,
          project: false,
        },
        skipped: false,
        startedAt: new Date(),
      };
    }

    // Ensure workspace is marked as complete (it's auto-created)
    user.onboardingState.completedSteps.workspace = true;

    // Mark step as complete
    user.onboardingState.completedSteps[step] = true;

    // Determine next step (skip workspace, it's auto-created)
    if (!user.onboardingState.completedSteps.agent) {
      user.onboardingState.currentStep = 'agent';
    } else if (!user.onboardingState.completedSteps.project) {
      user.onboardingState.currentStep = 'project';
    } else {
      // All steps complete!
      user.onboardingState.currentStep = 'completed';
      user.onboardingState.completed = true;
      user.onboardingState.completedAt = new Date();
    }

    await userRepo.save(user);

    logger.info('✅ Onboarding step completed', {
      userId,
      step,
      currentStep: user.onboardingState.currentStep,
      allComplete: user.onboardingState.completed,
    });

    res.json({ 
      onboardingState: user.onboardingState,
      message: `Step "${step}" completed successfully`,
    });
  } catch (error) {
    logger.error('❌ Error updating onboarding state', { error });
    res.status(500).json({ error: 'Failed to update onboarding state' });
  }
});

/**
 * Skip onboarding entirely
 */
router.post('/skip', authenticate, async (req: Request, res: Response): Promise<any> => {
  try {
    const userId = (req as any).userId;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    user.onboardingState = {
      completed: true,
      currentStep: 'completed',
      completedSteps: {
        workspace: false,
        agent: false,
        project: false,
      },
      skipped: true,
      startedAt: user.onboardingState?.startedAt || new Date(),
      completedAt: new Date(),
    };

    await userRepo.save(user);

    logger.info('⏭️ User skipped onboarding', { userId });

    res.json({ 
      onboardingState: user.onboardingState,
      message: 'Onboarding skipped successfully',
    });
  } catch (error) {
    logger.error('❌ Error skipping onboarding', { error });
    res.status(500).json({ error: 'Failed to skip onboarding' });
  }
});

/**
 * Reset onboarding (for testing or re-onboarding)
 */
router.post('/reset', authenticate, async (req: Request, res: Response): Promise<any> => {
  try {
    const userId = (req as any).userId;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    user.onboardingState = {
      completed: false,
      currentStep: 'agent', // Start with agent (workspace is auto-created)
      completedSteps: {
        workspace: true, // Workspace is auto-created
        agent: false,
        project: false,
      },
      skipped: false,
      startedAt: new Date(),
    };

    await userRepo.save(user);

    logger.info('🔄 Onboarding reset', { userId });

    res.json({ 
      onboardingState: user.onboardingState,
      message: 'Onboarding reset successfully',
    });
  } catch (error) {
    logger.error('❌ Error resetting onboarding', { error });
    res.status(500).json({ error: 'Failed to reset onboarding' });
  }
});

export default router;

