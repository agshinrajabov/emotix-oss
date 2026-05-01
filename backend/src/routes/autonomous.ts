import { Router } from 'express';
import { AppDataSource } from '../config/database';
import { Workspace } from '../models/Workspace';
import { AutonomousTask } from '../models/AutonomousTask';
import { AutonomousCycle } from '../models/AutonomousCycle';
import { Agent } from '../models/Agent';
import { authMiddleware as auth } from '../middleware/auth';
import { logger } from '../config/logger';
import { AutoPOAgent } from '../services/AutoPOAgent';
import { getAIDirector } from '../services/AIDirector';
import { CostTrackingService } from '../services/CostTrackingService';

const router = Router();

/**
 * ✅ GET workspace autonomous configuration
 */
router.get('/workspaces/:workspaceId/autonomous/config', auth, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId },
    });

    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    // Check ownership
    if (workspace.ownerId !== (req as any).userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    return res.json({
      data: {
        enabled: workspace.autonomousModeActive,
        config: workspace.autonomousConfig || null,
        phase: workspace.autonomousPhase || 'idle',
        goals: workspace.autonomousGoals || null,
      },
    });
  } catch (error) {
    logger.error('Failed to get autonomous config', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * ✅ ENABLE/DISABLE autonomous mode
 */
router.post('/workspaces/:workspaceId/autonomous/toggle', auth, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const { enabled, config } = req.body;

    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId },
    });

    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    if (workspace.ownerId !== (req as any).userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    // If enabling autonomous mode
    if (enabled) {
      // ✅ BACKGROUND MODE: AI Autopilot runs invisibly without creating visible agents
      // The AI Director handles everything in the background
      
      // Check if user explicitly provided a PO agent to use (optional)
      let poAgentId = config?.poAgentId || null;
      
      if (poAgentId) {
        // Verify the provided agent exists
        const agentRepo = AppDataSource.getRepository(Agent);
        const poAgent = await agentRepo.findOne({
          where: { id: poAgentId, workspace: { id: workspaceId } },
        });

        if (!poAgent) {
          return res.status(400).json({ error: 'Specified agent not found' });
        }
        logger.info('✅ Using user-specified agent for autonomous mode', { workspaceId, poAgentId });
      } else {
        // ✅ BACKGROUND MODE: No visible agent - AI Director runs in background
        logger.info('🤖 Autonomous mode enabled in BACKGROUND mode (no visible agent)', { workspaceId });
      }

      // Set defaults - poAgentId can be null for background mode
      const fullConfig = {
        enabled: true,
        poAgentId, // Can be null for background mode
        backgroundMode: !poAgentId, // Flag to indicate background-only operation
        cycleInterval: config?.cycleInterval || 2, // More human-like frequency
        qualityThreshold: config?.qualityThreshold || 70,
        safetyLimits: {
          maxCostPerDay: config?.safetyLimits?.maxCostPerDay || 10,
          maxTasksPerDay: config?.safetyLimits?.maxTasksPerDay || 20,
          maxConcurrentTasks: config?.safetyLimits?.maxConcurrentTasks || 3,
        },
        notifications: {
          dailySummary: config?.notifications?.dailySummary ?? true,
          criticalOnly: config?.notifications?.criticalOnly ?? false,
          emailAlerts: config?.notifications?.emailAlerts ?? false,
        },
        learningEnabled: config?.learningEnabled ?? true,
        lastCycleAt: undefined,
        nextCycleAt: new Date(Date.now() + 60 * 1000), // Start in 1 minute
      };

      workspace.autonomousConfig = fullConfig;
      workspace.autonomousModeActive = true;

      await workspaceRepo.save(workspace);

      logger.info('✅ Autonomous mode enabled', { workspaceId, backgroundMode: !poAgentId });
      return res.json({ data: { enabled: true, config: fullConfig } });
    } else {
      // Disable
      workspace.autonomousModeActive = false;
      await workspaceRepo.save(workspace);

      logger.info('🛑 Autonomous mode disabled', { workspaceId });
      return res.json({ data: { enabled: false } });
    }
  } catch (error) {
    logger.error('Failed to toggle autonomous mode', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * ✅ GET autonomous cycles (history)
 */
router.get('/workspaces/:workspaceId/autonomous/cycles', auth, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const cycleRepo = AppDataSource.getRepository(AutonomousCycle);

    const cycles = await cycleRepo.find({
      where: { workspaceId },
      order: { cycleNumber: 'DESC' },
      take: 20,
    });

    return res.json({ data: cycles });
  } catch (error) {
    logger.error('Failed to get autonomous cycles', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * ✅ GET autonomous tasks
 * 🔥 FIX: Filter out tasks whose executedTask was deleted
 */
router.get('/workspaces/:workspaceId/autonomous/tasks', auth, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const { status } = req.query;

    const autonomousTaskRepo = AppDataSource.getRepository(AutonomousTask);

    // ✅ Use query builder to only get tasks with existing executedTask
    let query = autonomousTaskRepo
      .createQueryBuilder('autonomousTask')
      .leftJoinAndSelect('autonomousTask.assignedTo', 'assignedTo')
      .leftJoinAndSelect('autonomousTask.executedTask', 'executedTask')
      .leftJoinAndSelect('autonomousTask.project', 'project')
      .where('autonomousTask.workspaceId = :workspaceId', { workspaceId })
      .andWhere('executedTask.id IS NOT NULL') // ✅ Only tasks with valid executedTask
      .orderBy('autonomousTask.createdAt', 'DESC')
      .take(50);

    if (status) {
      query = query.andWhere('autonomousTask.status = :status', { status });
    }

    const tasks = await query.getMany();

    return res.json({ data: tasks });
  } catch (error) {
    logger.error('Failed to get autonomous tasks', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * ✅ TRIGGER manual cycle (for testing)
 */
router.post('/workspaces/:workspaceId/autonomous/trigger-cycle', auth, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId },
    });

    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    if (workspace.ownerId !== (req as any).userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    if (!workspace.autonomousConfig || !workspace.autonomousConfig.poAgentId) {
      return res.status(400).json({ error: 'Autonomous mode not configured' });
    }

    // 💰 Check & deduct autopilot cycle credits
    const { CreditService } = await import('../services/CreditService');
    const canRun = await CreditService.canAutopilotRun(workspace.ownerId);
    if (!canRun.canRun) {
      return res.status(402).json({
        error: 'Insufficient credits',
        message: canRun.reason || 'Not enough credits to run autonomous cycle.',
      });
    }
    await CreditService.deductAutopilotCycle(workspace.ownerId);

    // Run cycle immediately
    const poAgent = new AutoPOAgent(workspaceId, workspace.autonomousConfig.poAgentId);
    const cycle = await poAgent.runAutonomousCycle();

    logger.info('✅ Manual autonomous cycle triggered', {
      workspaceId,
      cycleNumber: cycle.cycleNumber,
    });

    return res.json({
      data: cycle,
      message: 'Autonomous cycle completed successfully',
    });
  } catch (error) {
    logger.error('Failed to trigger autonomous cycle', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * ✅ EMERGENCY STOP - Stop all autonomous tasks
 */
router.post('/workspaces/:workspaceId/autonomous/emergency-stop', auth, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId },
    });

    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    if (workspace.ownerId !== (req as any).userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    // Disable autonomous mode
    workspace.autonomousModeActive = false;
    await workspaceRepo.save(workspace);

    // Cancel all pending/running autonomous tasks
    const autonomousTaskRepo = AppDataSource.getRepository(AutonomousTask);
    await autonomousTaskRepo
      .createQueryBuilder()
      .update(AutonomousTask)
      .set({ status: 'failed', autoRejectionReason: 'Emergency stop by user' })
      .where('workspaceId = :workspaceId', { workspaceId })
      .andWhere('status IN (:...statuses)', { statuses: ['approved', 'running'] })
      .execute();

    logger.warn('🚨 EMERGENCY STOP triggered', { workspaceId, userId: req.user!.id });

    return res.json({ data: { stopped: true }, message: 'All autonomous tasks stopped' });
  } catch (error) {
    logger.error('Failed to emergency stop', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * ✅ CANCEL individual autonomous task
 */
router.post('/tasks/:taskId/cancel', auth, async (req, res) => {
  try {
    const { taskId } = req.params;
    const autonomousTaskRepo = AppDataSource.getRepository(AutonomousTask);

    const task = await autonomousTaskRepo.findOne({
      where: { id: taskId },
      relations: ['workspace'],
    });

    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    // Check ownership
    if (task.workspace.ownerId !== req.user!.id) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    // Can only cancel approved or running tasks
    if (task.status !== 'approved' && task.status !== 'running') {
      return res.status(400).json({ 
        error: 'Can only cancel approved or running tasks',
        currentStatus: task.status,
      });
    }

    // Cancel the task
    task.status = 'failed';
    task.autoRejectionReason = 'Cancelled by user';
    await autonomousTaskRepo.save(task);

    logger.info('✅ Autonomous task cancelled', {
      taskId,
      userId: (req as any).userId,
      previousStatus: task.status,
    });

    return res.json({
      data: task,
      message: 'Task cancelled successfully',
    });
  } catch (error) {
    logger.error('Failed to cancel autonomous task', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// ============================================================================
// AI DIRECTOR ENDPOINTS
// ============================================================================

/**
 * ✅ GET AI Director activity log
 */
router.get('/workspaces/:workspaceId/director/activity', auth, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId },
    });

    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    if (workspace.ownerId !== (req as any).userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const director = getAIDirector(workspaceId);
    const activities = director.getActivityLog();

    return res.json({ data: activities });
  } catch (error) {
    logger.error('Failed to get director activity', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * ✅ GET AI Director pending approvals
 */
router.get('/workspaces/:workspaceId/director/approvals', auth, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId },
    });

    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    if (workspace.ownerId !== (req as any).userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const director = getAIDirector(workspaceId);
    const approvals = director.getPendingApprovals();

    return res.json({ data: approvals });
  } catch (error) {
    logger.error('Failed to get director approvals', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * ✅ POST approve/reject AI Director decision
 */
router.post('/workspaces/:workspaceId/director/approvals/:decisionId', auth, async (req, res) => {
  try {
    const { workspaceId, decisionId } = req.params;
    const { approved, feedback } = req.body;

    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId },
    });

    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    if (workspace.ownerId !== (req as any).userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const director = getAIDirector(workspaceId);
    await director.handleApproval(decisionId, approved, feedback);

    return res.json({ 
      data: { success: true },
      message: approved ? 'Decision approved' : 'Decision rejected',
    });
  } catch (error) {
    logger.error('Failed to handle director approval', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * ✅ POST send command to AI Director
 */
router.post('/workspaces/:workspaceId/director/command', auth, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const { command } = req.body;

    if (!command || typeof command !== 'string') {
      return res.status(400).json({ error: 'Command is required' });
    }

    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId },
    });

    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    if (workspace.ownerId !== (req as any).userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const director = getAIDirector(workspaceId);
    await director.executeCommand(command);

    return res.json({ 
      data: { success: true },
      message: 'Command sent to AI Director',
    });
  } catch (error) {
    logger.error('Failed to send director command', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * ✅ POST trigger AI Director cycle manually
 */
router.post('/workspaces/:workspaceId/director/run-cycle', auth, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId },
    });

    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    if (workspace.ownerId !== (req as any).userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const director = getAIDirector(workspaceId);
    await director.runCycle();

    return res.json({ 
      data: { success: true },
      message: 'AI Director cycle completed',
    });
  } catch (error) {
    logger.error('Failed to run director cycle', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * ✅ GET workspace budget status
 */
router.get('/workspaces/:workspaceId/budget', auth, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId },
    });

    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    if (workspace.ownerId !== (req as any).userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const maxCostPerDay = workspace.autonomousConfig?.safetyLimits?.maxCostPerDay || 10;
    const budgetStatus = await CostTrackingService.checkBudget(workspaceId, maxCostPerDay);
    const dailyCost = await CostTrackingService.getDailyCost(workspaceId);

    return res.json({ 
      data: {
        ...budgetStatus,
        limit: maxCostPerDay,
        details: dailyCost,
      },
    });
  } catch (error) {
    logger.error('Failed to get budget status', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;

