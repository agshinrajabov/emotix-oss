import Queue, { Job } from 'bull';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { agentOrchestrator } from '../services/AgentOrchestrator';
import { AppDataSource } from '../config/database';
import { AgentActionService } from '../services/AgentActionService';
import { Agent as AgentModel } from '../models/Agent';
import { Task } from '../models/Task';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { MasterDeliverableService } from '../services/MasterDeliverableService';
import { TaskDeliveryPackage } from '../models/TaskDeliveryPackage';
import { WorkflowExecutionService } from '../services/WorkflowExecutionService';

/**
 * Bull Worker for Processing Agent Tasks
 * 
 * ✅ ENHANCED: Handles subtask completion, parent task aggregation,
 * delivery package creation, and WebSocket event emission.
 */

const masterDeliverableService = new MasterDeliverableService();

// Create task queue
export const taskQueue = new Queue('agent-tasks', {
  redis: {
    host: config.redis.host,
    port: config.redis.port,
  },
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: 100, // Keep last 100 completed jobs
    removeOnFail: 500, // Keep last 500 failed jobs
  },
  settings: {
    lockDuration: 1200000, // ⏱️ 20 minutes — covers longest tool (conduct_ai_interview with many participants)
    stalledInterval: 600000, // Check for stalled jobs every 10 mins
    maxStalledCount: 2, // Allow 2 restarts if actually stalled
  },
});

// Job types
export interface AgentTaskJob {
  agentId: string;
  taskId: string;
  task: any;
  workspaceId: string;
  projectId?: string;
}

/**
 * Process agent task jobs
 */
taskQueue.process('agent-task', async (job: Job<AgentTaskJob>) => {
  const { agentId, taskId, task, workspaceId, projectId } = job.data;
  const startTime = Date.now();

  // 🔥 CRITICAL FIX: Ensure DB is initialized in worker process
  if (!AppDataSource.isInitialized) {
    logger.info('🔌 [QUEUE] Initializing database connection...');
    await AppDataSource.initialize();
  }

  const taskRepo = AppDataSource.getRepository(Task);

  logger.info('🔄 [QUEUE] Processing agent task job', {
    jobId: job.id,
    agentId,
    taskId,
    taskTitle: task.title,
  });

  try {
    // 1️⃣ Load task with full relations
    const taskWithRelations = await taskRepo.findOne({
      where: { id: taskId },
      relations: ['assignedTo', 'project', 'project.workspace', 'parentTask'],
    });

    if (!taskWithRelations) {
      logger.warn('⚠️ [QUEUE] Task not found — aborting job permanently (no retry)', {
        jobId: job.id,
        taskId,
        agentId,
      });
      // Return instead of throw — retrying a deleted task is futile
      return { output: `Task ${taskId} not found — job terminated` };
    }

    // 🛑 CRITICAL FIX: Check if task was cancelled while in queue
    if (taskWithRelations.status === 'cancelled') {
       logger.warn('🛑 [QUEUE] Task was cancelled before execution started - Aborting', {
         taskId,
         status: taskWithRelations.status
       });
       // Just marking progress complete to remove from active queue
       await job.progress(100); 
       return { output: 'Task cancelled' };
    }

    // 2️⃣ Mark task as in_progress and emit WebSocket event
    taskWithRelations.status = 'in_progress';
    await taskRepo.save(taskWithRelations);

    emitToWorkspace(workspaceId, 'task_update', {
      taskId,
      parentTaskId: taskWithRelations.parentTaskId,
      status: 'in_progress',
    });

    // 3️⃣ Get or create agent instance
    const agentRepo = AppDataSource.getRepository(AgentModel);
    const agentModel = await agentRepo.findOne({ 
      where: { id: agentId },
      relations: ['workspace', 'reportsTo']
    });
    
    if (!agentModel) {
      logger.warn('⚠️ [QUEUE] Agent not found — aborting job permanently (no retry)', {
        jobId: job.id,
        agentId,
        taskId,
      });
      // Return instead of throw — retrying a deleted agent is futile
      return { output: `Agent ${agentId} not found — job terminated` };
    }



    // Update job progress
    await job.progress(10);

    // 4️⃣ Process task using orchestrator
    // Start heartbeat to keep Bull lock alive during long-running tools (e.g. conduct_ai_interview)
    let progressValue = 10;
    const heartbeat = setInterval(async () => {
      progressValue = Math.min(progressValue + 5, 65); // Cap at 65%, leave 70+ for completion
      try { await job.progress(progressValue); } catch {}
    }, 60000); // Every 60 seconds

    let taskResult: any;
    try {
      taskResult = await agentOrchestrator.runTask(agentId, taskWithRelations);
    } finally {
      clearInterval(heartbeat);
    }

    await job.progress(70);

    // 5️⃣ Reload task to get updated status (runTask may have marked it complete)
    const reloadedTask = await taskRepo.findOne({
      where: { id: taskId },
      relations: ['assignedTo', 'parentTask'],
    });

    if (!reloadedTask) {
      logger.warn('⚠️ [QUEUE] Task deleted during execution — skipping completion', {
        jobId: job.id,
        taskId,
        agentId,
      });
      return taskResult;
    }

    // 6️⃣ Ensure task is marked as completed
    // 🔥 CRITICAL FIX: Don't force completion if task has incomplete subtasks
    // The AgentOrchestrator keeps parent tasks "in_progress" while subtasks run.
    // We must respect that state.
    const hasSubtasks = await taskRepo.count({ where: { parentTaskId: taskId } });
    const isParentTask = hasSubtasks > 0;

    if (!isParentTask && reloadedTask.status !== 'completed') {
      reloadedTask.status = 'completed';
      reloadedTask.completedAt = new Date();
      reloadedTask.result = taskResult?.output || taskResult || 'Completed';
      await taskRepo.save(reloadedTask);

      logger.info('✅ [QUEUE] Task marked as completed', {
        taskId,
        taskTitle: reloadedTask.title,
      });

      // Emit task completed — only here, not duplicated
      emitToWorkspace(workspaceId, 'task_completed', {
        taskId,
        parentTaskId: reloadedTask.parentTaskId,
        status: 'completed',
        result: reloadedTask.result,
      });
    } else if (!isParentTask) {
      // Orchestrator already completed — skip duplicate emission
      logger.info('⏭️ [QUEUE] Task already completed by orchestrator, skipping duplicate event', { taskId });
    } else if (isParentTask) {
       logger.info('⏳ [QUEUE] Parent task waiting for subtasks (keeping in_progress)', {
         taskId,
         subtaskCount: hasSubtasks
       });

       // Ensure we emit the correct status (in_progress) for parent tasks
       emitToWorkspace(workspaceId, 'task_update', {
         taskId,
         status: 'in_progress',
         result: 'Waiting for subtasks...'
       });

       // Skip further processing for parent tasks
       await job.progress(100);
       return taskResult;
    }

    await job.progress(90);

    // 7️⃣ Log action for tracking
    // NOTE: Parent task completion is handled by AgentOrchestrator (authoritative path).
    // checkAndCompleteParentTask() is kept as a deprecated safety net only.
    await AgentActionService.saveAction({
      agentId,
      workspaceId,
      taskId,
      projectId: projectId || null,
      actionType: 'task_processing',
      actionName: task.title,
      inputData: task,
      outputData: taskResult,
      durationMs: Date.now() - startTime,
      tokensUsed: taskResult?.metadata?.tokensUsed || null,
      cost: taskResult?.metadata?.cost || null,
      status: 'completed',
    });

    await job.progress(100);

    logger.info('✅ [QUEUE] Agent task job completed', {
      jobId: job.id,
      agentId,
      taskId,
      duration: Date.now() - startTime,
    });

    return taskResult;
  } catch (error) {
    const duration = Date.now() - startTime;
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    const isCancellation = errorMsg.includes('cancelled');

    if (isCancellation) {
      logger.warn('🛑 [QUEUE] Agent task was cancelled', {
        jobId: job.id,
        agentId,
        taskId,
        duration,
      });
    } else {
      logger.error('❌ [QUEUE] Agent task failed', {
        jobId: job.id,
        agentId,
        taskId,
        error: errorMsg,
        duration,
      });
    }

    // Mark task as failed/cancelled
    try {
      const failedTask = await taskRepo.findOne({ where: { id: taskId } });
      if (failedTask) {
        failedTask.status = isCancellation ? 'cancelled' : 'failed';
        failedTask.result = isCancellation ? 'Task was cancelled' : `Error: ${errorMsg}`;
        await taskRepo.save(failedTask);

        emitToWorkspace(workspaceId, 'task_update', {
          taskId,
          parentTaskId: failedTask.parentTaskId,
          status: 'failed',
          error: error instanceof Error ? error.message : 'Unknown error',
        });

        // Notify workflow of node failure (if this task belongs to a workflow)
        if (failedTask.metadata?.workflowExecutionId && failedTask.metadata?.workflowNodeId) {
          try {
            const workflowExecutionService = new WorkflowExecutionService();
            await workflowExecutionService.onNodeFailed(
              failedTask.metadata.workflowExecutionId,
              failedTask.metadata.workflowNodeId,
              error instanceof Error ? error.message : 'Unknown error'
            );
          } catch (wfErr) {
            logger.error('Failed to notify workflow of node failure', { error: wfErr });
          }
        }
      }
    } catch (saveError) {
      logger.error('Failed to update task status after error', { taskId, saveError });
    }

    // Log failed action
    await AgentActionService.saveAction({
      agentId,
      workspaceId,
      taskId,
      projectId: projectId || null,
      actionType: 'task_processing',
      actionName: task.title,
      inputData: task,
      durationMs: duration,
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : 'Unknown error',
    });

    throw error;
  }
});

/**
 * Check if all sibling subtasks are completed and complete the parent task
 * @deprecated Parent task completion is now handled by AgentOrchestrator.
 * Kept as a safety net — can be fully removed once orchestrator path is verified stable.
 */
async function checkAndCompleteParentTask(
  parentTaskId: string,
  workspaceId: string,
  _projectId?: string
): Promise<void> {
  const taskRepo = AppDataSource.getRepository(Task);

  // Load all subtasks for this parent
  const subtasks = await taskRepo.find({
    where: { parentTaskId },
    order: { order: 'ASC' },
  });

  const completedCount = subtasks.filter(st => st.status === 'completed').length;
  const failedCount = subtasks.filter(st => st.status === 'failed' || st.status === 'blocked' || st.status === 'cancelled').length;
  const totalCount = subtasks.length;
  const allDone = (completedCount + failedCount) === totalCount;

  logger.info('📊 [QUEUE] Subtask completion check', {
    parentTaskId,
    completedCount,
    failedCount,
    totalCount,
    allDone,
  });

  if (!allDone) {
    // Not all subtasks finished yet
    return;
  }

  // All subtasks are done - complete the parent task
  const parentTask = await taskRepo.findOne({
    where: { id: parentTaskId },
    relations: ['project', 'project.workspace'],
  });

  if (!parentTask) {
    logger.error('Parent task not found', { parentTaskId });
    return;
  }

  // Already completed? Skip
  if (parentTask.status === 'completed') {
    logger.info('Parent task already completed', { parentTaskId });
    return;
  }

  logger.info('🎯 [QUEUE] All subtasks done, completing parent task with delivery package', {
    parentTaskId,
    parentTitle: parentTask.title,
    subtaskCount: totalCount,
    completedCount,
    failedCount,
  });

  try {
    // 1️⃣ Update master deliverable (aggregates all subtask deliverables)
    try {
      const masterDeliverable = await masterDeliverableService.createOrUpdateMasterDeliverable(parentTaskId);
      logger.info('📦 [QUEUE] Master deliverable updated', {
        masterDeliverableId: masterDeliverable.id,
        parentTaskId,
      });
    } catch (masterError) {
      logger.warn('⚠️ [QUEUE] Failed to update master deliverable', {
        error: masterError instanceof Error ? masterError.message : 'Unknown error',
        parentTaskId,
      });
    }

    // 2️⃣ Create delivery package (CRITICAL: Must succeed)
    try {
      await agentOrchestrator.createDeliveryPackage(parentTaskId);
      logger.info('📦 [QUEUE] Delivery package created', { parentTaskId });

      // Update package with partial completion metadata
      if (failedCount > 0) {
        const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
        const pkg = await packageRepo.findOne({ where: { taskId: parentTaskId }, order: { createdAt: 'DESC' } });
        if (pkg) {
          pkg.isPartial = true;
          pkg.failedSubtaskCount = failedCount;
          pkg.totalSubtaskCount = totalCount;
          await packageRepo.save(pkg);
        }
      }

      // Emit deliverable created event for frontend
      emitToWorkspace(workspaceId, 'deliverable_created', {
        taskId: parentTaskId,
        type: 'delivery_package',
      });
    } catch (packageError) {
      logger.error('❌ [QUEUE] Failed to create delivery package - aborting completion', {
        error: packageError instanceof Error ? packageError.message : 'Unknown error',
        parentTaskId,
      });
      // 🔥 CRITICAL FIX: Re-throw to prevent marking task as completed without report
      throw new Error(`Failed to create delivery package: ${packageError instanceof Error ? packageError.message : 'Unknown'}`);
    }

    // 3️⃣ Build result summary from subtasks
    const subtaskSummaries = subtasks.map(st => {
      const status = st.status === 'completed' ? '✅' : (st.status === 'failed' || st.status === 'blocked') ? '❌' : '⏳';
      return `${status} **${st.title}**: ${st.result || st.status}`;
    }).join('\n\n');

    // 4️⃣ Mark parent task as completed
    parentTask.status = 'completed';
    parentTask.completedAt = new Date();
    parentTask.result = `# Task Completed with ${completedCount}/${totalCount} Subtasks\n\n${subtaskSummaries}`;
    await taskRepo.save(parentTask);

    // 5️⃣ Emit parent task completed event
    emitToWorkspace(workspaceId, 'task_completed', {
      taskId: parentTaskId,
      status: 'completed',
      result: parentTask.result,
    });

    logger.info('✅ [QUEUE] Parent task completed with all subtasks', {
      parentTaskId,
      parentTitle: parentTask.title,
      completedCount,
      totalCount,
    });
  } catch (error) {
    logger.error('❌ [QUEUE] Failed to complete parent task', {
      parentTaskId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    // Re-throw to ensure the job is marked as failed/retried
    throw error;
  }
}

/**
 * Queue event handlers
 */
taskQueue.on('completed', (job) => {
  logger.info('📬 [QUEUE] Job completed', {
    jobId: job.id,
    taskId: job.data.taskId,
  });
});

taskQueue.on('failed', (job, error) => {
  logger.error('📭 [QUEUE] Job failed', {
    jobId: job?.id,
    taskId: job?.data?.taskId,
    error: error.message,
    attempts: job?.attemptsMade,
  });
});

taskQueue.on('stalled', (job) => {
  logger.warn('⏸️ [QUEUE] Job stalled', {
    jobId: job.id,
    taskId: job.data.taskId,
  });
});

/**
 * Helper function to add agent task to queue
 */
export async function queueAgentTask(data: AgentTaskJob): Promise<Job<AgentTaskJob>> {
  return await taskQueue.add('agent-task', data, {
    priority: data.task.priority === 'urgent' ? 1 : data.task.priority === 'high' ? 2 : 5,
  });
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, closing queue...');
  await taskQueue.close();
  process.exit(0);
});

export default taskQueue;
