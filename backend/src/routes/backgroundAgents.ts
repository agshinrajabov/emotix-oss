import express, { Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/auth';
import { BackgroundAgentService } from '../services/BackgroundAgentService';
import { AppDataSource } from '../config/database';
import { Workspace } from '../models/Workspace';
import { Subscription } from '../models/Subscription';
import { BackgroundAgentType } from '../models/BackgroundAgent';
import { logger } from '../config/logger';

const router = express.Router();

router.use(authenticate);

/**
 * GET /api/background-agents/workspace/:workspaceId
 * Get all background agents for a workspace
 */
router.get('/workspace/:workspaceId', async (req: AuthRequest, res: Response) => {
  try {
    const { workspaceId } = req.params;

    // Verify workspace access
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId },
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    const agents = await BackgroundAgentService.getWorkspaceAgents(workspaceId);

    // Remove cost/token information for regular users (SuperAdmin only)
    const sanitizedAgents = agents.map(agent => {
      const sanitized = { ...agent };
      
      // Remove cost data from stats
      if (sanitized.stats) {
        const { totalTokensUsed, totalCostUSD, ...statsWithoutCost } = sanitized.stats;
        sanitized.stats = statsWithoutCost;
      }
      
      // Remove cost data from lastJobResult
      if (sanitized.lastJobResult) {
        const { tokensUsed, costUSD, ...jobResultWithoutCost } = sanitized.lastJobResult;
        sanitized.lastJobResult = jobResultWithoutCost;
      }
      
      return sanitized;
    });

    res.json({
      data: sanitizedAgents,
      message: 'Background agents retrieved successfully',
    });
  } catch (error: any) {
    logger.error('Get background agents error', { error: error.message });
    res.status(500).json({ error: 'Failed to retrieve background agents' });
  }
});

/**
 * POST /api/background-agents/workspace/:workspaceId
 * Create a new background agent
 */
router.post('/workspace/:workspaceId', async (req: AuthRequest, res: Response) => {
  try {
    const { workspaceId } = req.params;
    const { type, config } = req.body;

    // Verify workspace access
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId },
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    // Check subscription plan
    const subscriptionRepo = AppDataSource.getRepository(Subscription);
    const subscription = await subscriptionRepo.findOne({
      where: {
        user: { id: req.userId! },
        workspace: { id: workspaceId },
      },
    });

    const planTier = subscription?.planTier || 'free';

    // FREE plan: No background agents
    if (planTier === 'free') {
      res.status(403).json({
        error: 'Background agents are not available on the Free plan',
        upgradeRequired: true,
      });
      return;
    }

    // PRO plan: Max 1 agent (project_monitor only)
    if (planTier === 'pro') {
      const existingAgents = await BackgroundAgentService.getWorkspaceAgents(workspaceId);
      if (existingAgents.length >= 1) {
        res.status(403).json({
          error: 'PRO plan allows only 1 background agent',
          upgradeRequired: true,
        });
        return;
      }
      if (type !== 'project_monitor') {
        res.status(403).json({
          error: 'PRO plan only supports Project Monitor agent',
          upgradeRequired: true,
        });
        return;
      }
    }

    // TEAM plan: Unlimited agents

    const agent = await BackgroundAgentService.createAgent(
      workspaceId,
      type as BackgroundAgentType,
      config || {}
    );

    res.status(201).json({
      data: agent,
      message: 'Background agent created successfully',
    });
  } catch (error: any) {
    logger.error('Create background agent error', { error: error.message });
    res.status(500).json({ error: 'Failed to create background agent' });
  }
});

/**
 * PATCH /api/background-agents/:agentId/pause
 * Pause a background agent (user can disable)
 */
router.patch('/:agentId/pause', async (req: AuthRequest, res: Response) => {
  try {
    const { agentId } = req.params;

    const agent = await BackgroundAgentService.pauseAgent(agentId);

    res.json({
      data: agent,
      message: 'Background agent paused successfully',
    });
  } catch (error: any) {
    logger.error('Pause background agent error', { error: error.message });
    res.status(500).json({ error: error.message || 'Failed to pause background agent' });
  }
});

/**
 * PATCH /api/background-agents/:agentId/resume
 * Resume a paused background agent
 */
router.patch('/:agentId/resume', async (req: AuthRequest, res: Response) => {
  try {
    const { agentId } = req.params;

    const agent = await BackgroundAgentService.resumeAgent(agentId);

    res.json({
      data: agent,
      message: 'Background agent resumed successfully',
    });
  } catch (error: any) {
    logger.error('Resume background agent error', { error: error.message });
    res.status(500).json({ error: error.message || 'Failed to resume background agent' });
  }
});

/**
 * DELETE /api/background-agents/:agentId
 * Delete a background agent
 */
router.delete('/:agentId', async (req: AuthRequest, res: Response) => {
  try {
    const { agentId } = req.params;

    await BackgroundAgentService.deleteAgent(agentId);

    res.json({
      message: 'Background agent deleted successfully',
    });
  } catch (error: any) {
    logger.error('Delete background agent error', { error: error.message });
    res.status(500).json({ error: 'Failed to delete background agent' });
  }
});

/**
 * POST /api/background-agents/:agentId/execute
 * Manually trigger agent execution (for testing)
 */
router.post('/:agentId/execute', async (req: AuthRequest, res: Response) => {
  try {
    const { agentId } = req.params;

    const result = await BackgroundAgentService.executeAgent(agentId);

    // Remove cost/token information for regular users
    const { tokensUsed, promptTokens, completionTokens, costUSD, ...sanitizedResult } = result;

    res.json({
      data: sanitizedResult,
      message: 'Background agent executed successfully',
    });
  } catch (error: any) {
    logger.error('Execute background agent error', { error: error.message });
    res.status(500).json({ error: error.message || 'Failed to execute background agent' });
  }
});

export default router;

