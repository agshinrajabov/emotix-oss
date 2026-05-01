import { Router } from 'express';
import { AppDataSource } from '../config/database';
import { Task } from '../models/Task';
import { authenticate, AuthRequest } from '../middleware/auth';
import { logger } from '../config/logger';
import { emitToWorkspace } from '../websocket/WebSocketService';

const router = Router();

/**
 * GET /api/tasks/:taskId/subtasks
 * Get all sub-tasks for a parent task
 */
router.get('/:taskId/subtasks', authenticate, async (req: AuthRequest, res) => {
  logger.info('📋 Subtasks route hit', {
    taskId: req.params.taskId,
    userId: req.userId,
    path: req.path,
    url: req.url,
  });
  try {
    const taskRepo = AppDataSource.getRepository(Task);

    // Find parent task with workspace
    const parentTask = await taskRepo.findOne({
      where: { id: req.params.taskId },
      relations: ['project', 'project.workspace', 'project.workspace.owner'],
    });

    if (!parentTask) {
      return res.status(404).json({ error: 'Task not found' });
    }

    // Verify access
    if (parentTask.project.workspace.owner.id !== req.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    // Fetch sub-tasks using parentTaskId column (more reliable than relation)
    const subtasks = await taskRepo.find({
      where: { parentTaskId: req.params.taskId },
      order: { order: 'ASC' }, // ✅ FIX: Order by `order` field for correct sequencing
      relations: ['assignedTo'],
    });

    logger.info('Fetched subtasks', {
      taskId: req.params.taskId,
      subtaskCount: subtasks.length,
      userId: req.userId,
    });

    return res.json({
      data: subtasks,
      message: 'Subtasks retrieved successfully',
    });
  } catch (error) {
    logger.error('Failed to fetch subtasks', {
      taskId: req.params.taskId,
      userId: req.userId,
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    return res.status(500).json({ error: 'Failed to fetch subtasks' });
  }
});

/**
 * PATCH /api/tasks/subtasks/:subtaskId
 * Update a subtask (title, description)
 * If regenerate=true, will reset subtask and parent task (if completed) and trigger agent
 */
router.patch('/subtasks/:subtaskId', authenticate, async (req: AuthRequest, res) => {
  try {
    const { subtaskId } = req.params;
    const { title, description, regenerate } = req.body;

    const taskRepo = AppDataSource.getRepository(Task);

    // Find subtask with parent task and workspace
    const subtask = await taskRepo.findOne({
      where: { id: subtaskId },
      relations: [
        'project',
        'project.workspace',
        'project.workspace.owner',
        'parentTask',
        'assignedTo',
        'assignedTo.workspace',
      ],
    });

    if (!subtask) {
      return res.status(404).json({ error: 'Subtask not found' });
    }

    // Verify it's actually a subtask
    if (!subtask.parentTaskId) {
      return res.status(400).json({ error: 'This is not a subtask' });
    }

    // Verify access
    if (subtask.project.workspace.owner.id !== req.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    // Store original values to detect changes
    const originalTitle = subtask.title;
    const originalDescription = subtask.description || '';
    const originalStatus = subtask.status;

    // Update fields
    if (title !== undefined) {
      subtask.title = title;
    }
    if (description !== undefined) {
      subtask.description = description;
    }

    // ✅ NEW: If regenerate=true, reset subtask and parent task
    if (regenerate === true) {
      logger.info('🔄 Regenerating subtask after update', {
        subtaskId,
        parentTaskId: subtask.parentTaskId,
        originalStatus,
        userId: req.userId,
      });

      // Verify subtask has an assigned agent
      if (!subtask.assignedTo) {
        return res.status(400).json({ error: 'Subtask has no assigned agent. Cannot regenerate.' });
      }

      // ✅ CREDIT CHECK: Verify user has enough credits before regenerating
      const { CreditService } = await import('../services/CreditService');
      const userId = subtask.project.workspace.owner.id;

      // Estimate credits needed for this task type
      const taskType = subtask.requiredTool || 'conduct_ai_interview'; // Default fallback
      const creditEstimate = await CreditService.estimateTaskCredits(taskType, userId);

      if (!creditEstimate.hasEnoughCredits) {
        logger.warn('💰 Insufficient credits for task regeneration', {
          subtaskId,
          userId,
          required: creditEstimate.estimatedCredits,
          available: creditEstimate.currentBalance,
        });

        return res.status(402).json({
          error: 'Insufficient credits',
          message: `You need ${creditEstimate.estimatedCredits} credits to regenerate this task, but you only have ${Math.floor(creditEstimate.currentBalance)} credits.`,
          required: creditEstimate.estimatedCredits,
          available: creditEstimate.currentBalance,
        });
      }

      // Reset subtask to pending
      subtask.status = 'pending';
      subtask.result = null;
      subtask.completedAt = null;

      // ✅ Reset parent task if it's completed
      if (subtask.parentTask) {
        const parentTask = await taskRepo.findOne({
          where: { id: subtask.parentTaskId },
          relations: ['assignedTo'],
        });

        if (parentTask && parentTask.status === 'completed') {
          logger.info('🔄 Resetting parent task status (was completed)', {
            parentTaskId: parentTask.id,
            subtaskId,
          });
          parentTask.status = 'pending';
          await taskRepo.save(parentTask);

          // Emit WebSocket event for parent task
          emitToWorkspace(subtask.project.workspace.id, 'task_update', {
            taskId: parentTask.id,
            status: 'pending',
          });
        }
      }

      await taskRepo.save(subtask);

      // Emit WebSocket event for subtask
      emitToWorkspace(subtask.project.workspace.id, 'task_update', {
        taskId: subtask.id,
        parentTaskId: subtask.parentTaskId,
        status: 'pending',
      });

      // Trigger agent to regenerate subtask (async, don't wait)
      (async () => {
        try {
          // Type guard: assignedTo is already checked above, but TypeScript needs it here
          if (!subtask.assignedTo) {
            throw new Error('Subtask has no assigned agent');
          }
          const { agentOrchestrator } = await import('../services/AgentOrchestrator');
          await agentOrchestrator.runTask(subtask.assignedTo.id, subtask);
          logger.info('✅ Subtask regeneration triggered after update', { subtaskId });
        } catch (error) {
          logger.error('❌ Failed to trigger subtask regeneration after update', {
            subtaskId,
            error: error instanceof Error ? error.message : 'Unknown',
          });
          // Update subtask status to blocked on error
          subtask.status = 'blocked';
          subtask.result = `Regeneration failed: ${error instanceof Error ? error.message : 'Unknown error'}`;
          await taskRepo.save(subtask);
          
          emitToWorkspace(subtask.project.workspace.id, 'task_update', {
            taskId: subtask.id,
            parentTaskId: subtask.parentTaskId,
            status: 'blocked',
          });
        }
      })();

      return res.json({
        data: subtask,
        message: 'Subtask updated and regeneration started',
        regenerated: true,
      });
    }

    // Simple update (no regeneration)
    await taskRepo.save(subtask);

    logger.info('Subtask updated (simple update, no regeneration)', {
      subtaskId,
      parentTaskId: subtask.parentTaskId,
      titleChanged: title !== undefined && title !== originalTitle,
      descriptionChanged: description !== undefined && description !== originalDescription,
      userId: req.userId,
    });

    // Emit WebSocket event
    emitToWorkspace(subtask.project.workspace.id, 'task_update', {
      taskId: subtask.id,
      parentTaskId: subtask.parentTaskId,
      status: subtask.status,
    });

    return res.json({
      data: subtask,
      message: 'Subtask updated successfully',
      regenerated: false,
    });
  } catch (error) {
    logger.error('Failed to update subtask', {
      subtaskId: req.params.subtaskId,
      userId: req.userId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return res.status(500).json({ error: 'Failed to update subtask' });
  }
});

/**
 * POST /api/tasks/subtasks/:subtaskId/regenerate
 * Regenerate a subtask using AI agent
 * This will:
 * 1. Reset subtask status to 'pending'
 * 2. Clear result
 * 3. Trigger agent to regenerate the subtask
 */
router.post('/subtasks/:subtaskId/regenerate', authenticate, async (req: AuthRequest, res) => {
  try {
    const { subtaskId } = req.params;

    const taskRepo = AppDataSource.getRepository(Task);

    // Find subtask with all relations
    const subtask = await taskRepo.findOne({
      where: { id: subtaskId },
      relations: [
        'project',
        'project.workspace',
        'project.workspace.owner',
        'parentTask',
        'assignedTo',
        'assignedTo.workspace',
      ],
    });

    if (!subtask) {
      return res.status(404).json({ error: 'Subtask not found' });
    }

    // Verify it's actually a subtask
    if (!subtask.parentTaskId) {
      return res.status(400).json({ error: 'This is not a subtask' });
    }

    // Verify access
    if (subtask.project.workspace.owner.id !== req.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    // Verify subtask has an assigned agent
    if (!subtask.assignedTo) {
      return res.status(400).json({ error: 'Subtask has no assigned agent' });
    }

    logger.info('🔄 Regenerating subtask', {
      subtaskId,
      parentTaskId: subtask.parentTaskId,
      agentId: subtask.assignedTo.id,
      userId: req.userId,
    });

    // ✅ CREDIT CHECK: Verify user has enough credits before regenerating
    const { CreditService } = await import('../services/CreditService');
    const userId = subtask.project.workspace.owner.id;

    // Estimate credits needed for this task type
    const taskType = subtask.requiredTool || 'conduct_ai_interview'; // Default fallback
    const creditEstimate = await CreditService.estimateTaskCredits(taskType, userId);

    if (!creditEstimate.hasEnoughCredits) {
      logger.warn('💰 Insufficient credits for task regeneration', {
        subtaskId,
        userId,
        required: creditEstimate.estimatedCredits,
        available: creditEstimate.currentBalance,
      });

      return res.status(402).json({
        error: 'Insufficient credits',
        message: `You need ${creditEstimate.estimatedCredits} credits to regenerate this task, but you only have ${Math.floor(creditEstimate.currentBalance)} credits.`,
        required: creditEstimate.estimatedCredits,
        available: creditEstimate.currentBalance,
      });
    }

    // Reset subtask to pending
    subtask.status = 'pending';
    subtask.result = null;
    subtask.completedAt = null;
    await taskRepo.save(subtask);

    // Emit WebSocket event for status change
    emitToWorkspace(subtask.project.workspace.id, 'task_update', {
      taskId: subtask.id,
      parentTaskId: subtask.parentTaskId,
      status: 'pending',
    });

    // Trigger agent to regenerate subtask (async, don't wait)
    (async () => {
      try {
        if (!subtask.assignedTo) {
          throw new Error('Subtask has no assigned agent');
        }
        const { agentOrchestrator } = await import('../services/AgentOrchestrator');
        await agentOrchestrator.runTask(subtask.assignedTo.id, subtask);
        logger.info('✅ Subtask regeneration triggered', { subtaskId });
      } catch (error) {
        logger.error('❌ Failed to trigger subtask regeneration', {
          subtaskId,
          error: error instanceof Error ? error.message : 'Unknown',
        });
        // Update subtask status to blocked on error
        subtask.status = 'blocked';
        subtask.result = `Regeneration failed: ${error instanceof Error ? error.message : 'Unknown error'}`;
        await taskRepo.save(subtask);
        
        emitToWorkspace(subtask.project.workspace.id, 'task_update', {
          taskId: subtask.id,
          parentTaskId: subtask.parentTaskId,
          status: 'blocked',
        });
      }
    })();

    return res.json({
      data: subtask,
      message: 'Subtask regeneration started',
    });
  } catch (error) {
    logger.error('Failed to regenerate subtask', {
      subtaskId: req.params.subtaskId,
      userId: req.userId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return res.status(500).json({ error: 'Failed to regenerate subtask' });
  }
});


/**
 * POST /api/tasks/:taskId/force-stop
 * Force stop a running task without deleting it
 * Sets status to 'cancelled' and removes from active execution
 */
router.post('/:taskId/force-stop', authenticate, async (req: AuthRequest, res) => {
  try {
    const { taskId } = req.params;
    
    const taskRepository = AppDataSource.getRepository(Task);
    const task = await taskRepository.findOne({
      where: { id: taskId },
      relations: ['project', 'project.workspace', 'project.workspace.owner'],
    });

    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    // Check ownership
    if (task.project.workspace.owner.id !== req.userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Only force stop if task is in progress or pending
    if (task.status !== 'in_progress' && task.status !== 'pending') {
      return res.status(400).json({ 
        error: `Cannot force stop task with status: ${task.status}`,
        currentStatus: task.status
      });
    }

    logger.info('🛑 Force stopping task via API', { 
      taskId, 
      currentStatus: task.status,
      userId: req.userId 
    });

    // Import and call force stop
    const { agentOrchestrator } = await import('../services/AgentOrchestrator');
    await agentOrchestrator.forceStopTask(taskId);

    // Emit WebSocket event
    emitToWorkspace(task.project.workspace.id, 'task_update', {
      taskId: task.id,
      status: 'cancelled',
      parentTaskId: task.parentTaskId,
    });

    logger.info('✅ Task force stopped successfully via API', { taskId });

    return res.json({ 
      message: 'Task force stopped successfully',
      taskId: task.id,
      previousStatus: task.status,
      newStatus: 'cancelled'
    });
  } catch (error) {
    logger.error('Force stop task error', {
      taskId: req.params.taskId,
      userId: req.userId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return res.status(500).json({ error: 'Failed to force stop task' });
  }
});

export default router;

