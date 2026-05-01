import { AppDataSource } from '../config/database';
import { Task } from '../models/Task';
import { agentOrchestrator, AgentOrchestrator } from './AgentOrchestrator';
import { RateLimitHandler } from './RateLimitHandler';
import { logger } from '../config/logger';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { WorkflowExecution } from '../models/WorkflowExecution';

/**
 * TaskRecoveryService
 * Automatically detects and resumes tasks that were blocked due to network errors
 * Runs periodically to check for blocked tasks and retry them when internet is restored
 */
export class TaskRecoveryService {
  private static readonly CHECK_INTERVAL_MS = 5 * 60 * 1000; // Check every 5 minutes
  private static readonly MAX_RETRY_AGE_MS = 24 * 60 * 60 * 1000; // Don't retry tasks older than 24 hours
  private static intervalId: NodeJS.Timeout | null = null;
  private static isRunning = false;

  /**
   * Start the recovery service
   */
  static start(): void {
    if (this.isRunning) {
      logger.warn('TaskRecoveryService already running');
      return;
    }

    logger.info('🔄 Starting Task Recovery Service', {
      checkIntervalMinutes: this.CHECK_INTERVAL_MS / 60000,
    });

    // Run immediately on startup
    this.checkAndRecoverTasks().catch(err => {
      logger.error('Error in initial task recovery check', {
        error: err instanceof Error ? err.message : 'Unknown',
      });
    });

    // Then run periodically
    this.intervalId = setInterval(() => {
      this.checkAndRecoverTasks().catch(err => {
        logger.error('Error in periodic task recovery check', {
          error: err instanceof Error ? err.message : 'Unknown',
        });
      });
    }, this.CHECK_INTERVAL_MS);

    this.isRunning = true;
  }

  /**
   * Stop the recovery service
   */
  static stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.isRunning = false;
    logger.info('⏸️ Task Recovery Service stopped');
  }

  /**
   * Check for blocked tasks with network errors and attempt to recover them
   * Also checks for stalled in_progress tasks (tasks marked in_progress but not actually running)
   */
  static async checkAndRecoverTasks(): Promise<void> {
    try {
      const taskRepo = AppDataSource.getRepository(Task);
      
      // Find blocked tasks that have network-related blocked reasons
      const blockedTasks = await taskRepo.find({
        where: { status: 'blocked' },
        relations: ['assignedTo', 'project', 'project.workspace'],
      });

      // 🔥 NEW: Find stalled in_progress tasks (marked in_progress but not actually running)
      // A task is considered stalled if:
      // 1. Status is in_progress
      // 2. Updated more than 10 minutes ago (generous window for long-running tools like conduct_ai_interview)
      // 3. Not in currentTaskContext (not actually running)
      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
      const stalledTasks = await taskRepo.find({
        where: { 
          status: 'in_progress',
        },
        relations: ['assignedTo', 'project', 'project.workspace'],
      });

      // Filter to only tasks that are actually stalled (not in currentTaskContext)
      const actuallyStalledTasks = stalledTasks.filter(task => {
        const isOldEnough = new Date(task.updatedAt) < tenMinutesAgo;
        const isNotRunning = !Array.from(AgentOrchestrator.currentTaskContext.values())
          .some(runningTask => runningTask.id === task.id);
        return isOldEnough && isNotRunning;
      });

      const totalTasksToCheck = blockedTasks.length + actuallyStalledTasks.length;

      if (totalTasksToCheck === 0) {
        return;
      }

      logger.info('🔍 Checking blocked and stalled tasks for recovery', {
        blockedTaskCount: blockedTasks.length,
        stalledTaskCount: actuallyStalledTasks.length,
      });

      const now = Date.now();
      let recoveredCount = 0;
      let skippedCount = 0;

      for (const task of blockedTasks) {
        try {
          // Skip if task is too old (don't retry tasks older than 24 hours)
          const taskAge = now - new Date(task.updatedAt).getTime();
          if (taskAge > this.MAX_RETRY_AGE_MS) {
            skippedCount++;
            continue;
          }

          // Check if blocked reason indicates network error
          const blockedReason = (task.blockedReason || '').toLowerCase();
          const isNetworkError = RateLimitHandler.isNetworkError({ 
            message: blockedReason,
            code: '',
          });

          if (!isNetworkError) {
            // Not a network error, skip
            skippedCount++;
            continue;
          }

          // Check if task has an assigned agent
          if (!task.assignedTo) {
            logger.warn('Cannot recover task - no assigned agent', {
              taskId: task.id,
              taskTitle: task.title,
            });
            skippedCount++;
            continue;
          }

          // 🛡️ PRODUCTION FIX: Check if task has incomplete subtasks before recovering
          // Parent tasks should NOT be recovered if they have incomplete subtasks
          const subtaskCount = await taskRepo.count({
            where: { parentTaskId: task.id },
          });

          if (subtaskCount > 0) {
            // Task has subtasks - check if all are completed
            const completedSubtaskCount = await taskRepo.count({
              where: { 
                parentTaskId: task.id,
                status: 'completed',
              },
            });

            if (completedSubtaskCount < subtaskCount) {
              // Not all subtasks are completed - don't recover parent task
              logger.info('⏭️ Skipping blocked parent task - has incomplete subtasks', {
                taskId: task.id,
                taskTitle: task.title,
                subtaskCount,
                completedSubtaskCount,
                note: 'Parent task recovery skipped - wait for subtasks to complete',
              });
              skippedCount++;
              continue;
            }

            // All subtasks completed - mark parent as completed instead of recovering
            if (completedSubtaskCount === subtaskCount) {
              logger.info('✅ All subtasks completed - marking blocked parent task as completed', {
                taskId: task.id,
                taskTitle: task.title,
                subtaskCount,
                completedSubtaskCount,
              });

              await taskRepo.update(task.id, {
                status: 'completed',
                completedAt: new Date(),
                progress: 100,
                blockedReason: null,
              });

              if (task.project?.workspace) {
                emitToWorkspace(task.project.workspace.id, 'task_update', {
                  taskId: task.id,
                  status: 'completed',
                  message: 'All subtasks completed',
                });
              }

              skippedCount++;
              continue;
            }
          }

          // 🛡️ PRODUCTION FIX: Check parent task exists FIRST before any processing
          if (task.parentTaskId) {
            const parentTaskExists = await taskRepo.count({
              where: { id: task.parentTaskId },
            });
            
            if (!parentTaskExists) {
              logger.warn('⚠️ Parent task not found for blocked task - cancelling orphaned subtask', {
                taskId: task.id,
                taskTitle: task.title,
                parentTaskId: task.parentTaskId,
              });
              
              await taskRepo.update(task.id, {
                status: 'cancelled',
                blockedReason: 'Parent task was deleted. Subtask cancelled.',
                parentTaskId: undefined,
              });
              
              skippedCount++;
              continue;
            }
          }

          logger.info('🔄 Attempting to recover blocked task', {
            taskId: task.id,
            taskTitle: task.title,
            agentId: task.assignedTo.id,
            blockedReason: task.blockedReason,
            taskAgeHours: Math.round(taskAge / (60 * 60 * 1000)),
          });

          // Reset task status to in_progress
          task.status = 'in_progress';
          task.blockedReason = null; // Clear blocked reason
          await taskRepo.save(task);

          // Emit WebSocket event
          if (task.project?.workspace) {
            emitToWorkspace(task.project.workspace.id, 'task_update', {
              taskId: task.id,
              status: 'in_progress',
              message: 'Task recovery: Retrying after network error',
            });
          }

          // Attempt to resume task execution
          // Use a timeout to prevent hanging
          // 🔥 FIX: Use longer timeout for survey and interview tasks (can take up to 20 minutes)
          const isLongRunningTask = task.requiredTool === 'create_ai_survey' || 
                                    task.requiredTool === 'conduct_ai_survey' ||
                                    task.requiredTool === 'conduct_ai_interview';
          
          // Increase timeouts: 20 min for complex tasks, 10 min for regular tasks
          const recoveryTimeout = isLongRunningTask ? 1200000 : 600000;
          
          await RateLimitHandler.executeWithTimeout(
            async () => {
              await agentOrchestrator.runTask(task.assignedTo!.id, task);
            },
            recoveryTimeout,
            `Task recovery timed out for "${task.title}"`
          );

          recoveredCount++;
          logger.info('✅ Task recovered successfully', {
            taskId: task.id,
            taskTitle: task.title,
          });

        } catch (error: any) {
          // If recovery fails, mark task as blocked again with updated reason
          logger.error('❌ Task recovery failed', {
            taskId: task.id,
            taskTitle: task.title,
            error: error instanceof Error ? error.message : 'Unknown',
            errorCode: (error as any)?.code,
          });

          // Check if it's still a network error
          const isStillNetworkError = RateLimitHandler.isNetworkError(error);
          
          if (isStillNetworkError) {
            // Still network error - keep blocked but update reason
            task.blockedReason = `Network error during recovery: ${error.message}. Will retry automatically.`;
            await taskRepo.save(task);
          } else {
            // Different error - might be a real issue, keep blocked
            task.blockedReason = `Recovery failed: ${error.message}`;
            await taskRepo.save(task);
          }
        }
      }

      // 🔥 NEW: Process stalled tasks
      for (const task of actuallyStalledTasks) {
        try {
          if (!task.assignedTo) {
            skippedCount++;
            continue;
          }

          // 🛡️ PRODUCTION FIX: Check if task has incomplete subtasks before resuming
          // Parent tasks should NOT be resumed if they have incomplete subtasks
          const subtaskCount = await taskRepo.count({
            where: { parentTaskId: task.id },
          });

          if (subtaskCount > 0) {
            // Task has subtasks - check if all are completed
            const completedSubtaskCount = await taskRepo.count({
              where: { 
                parentTaskId: task.id,
                status: 'completed',
              },
            });

            const inProgressSubtaskCount = await taskRepo.count({
              where: { 
                parentTaskId: task.id,
                status: 'in_progress',
              },
            });

            if (completedSubtaskCount < subtaskCount) {
              // Not all subtasks are completed - don't resume parent task
              logger.info('⏭️ Skipping stalled parent task - has incomplete subtasks', {
                taskId: task.id,
                taskTitle: task.title,
                subtaskCount,
                completedSubtaskCount,
                inProgressSubtaskCount,
                note: 'Parent task will be auto-completed when all subtasks are done',
              });
              skippedCount++;
              continue;
            }

            // All subtasks completed - check if parent task should be marked as completed
            if (completedSubtaskCount === subtaskCount) {
              logger.info('✅ All subtasks completed - marking parent task as completed', {
                taskId: task.id,
                taskTitle: task.title,
                subtaskCount,
                completedSubtaskCount,
              });

              // Update parent task status to completed
              await taskRepo.update(task.id, {
                status: 'completed',
                completedAt: new Date(),
                progress: 100,
              });

              // Emit WebSocket event
              if (task.project?.workspace) {
                emitToWorkspace(task.project.workspace.id, 'task_update', {
                  taskId: task.id,
                  status: 'completed',
                  message: 'All subtasks completed',
                });
              }

              skippedCount++;
              continue; // Don't resume - task is now completed
            }
          }

          // 🛡️ PRODUCTION FIX: Check parent task exists FIRST before any processing
          // This prevents FK violations if parent was deleted while we were processing
          if (task.parentTaskId) {
            const parentTaskExists = await taskRepo.count({
              where: { id: task.parentTaskId },
            });
            
            if (!parentTaskExists) {
              logger.warn('⚠️ Parent task not found for stalled task - skipping (orphaned subtask)', {
                taskId: task.id,
                taskTitle: task.title,
                parentTaskId: task.parentTaskId,
                note: 'Parent task was deleted. Marking subtask as cancelled to prevent FK violation.',
              });
              
              // Mark orphaned subtask as cancelled instead of trying to resume
              await taskRepo.update(task.id, {
                status: 'cancelled',
                blockedReason: 'Parent task was deleted. Subtask cancelled.',
                parentTaskId: undefined, // Clear the invalid FK reference
              });
              
              skippedCount++;
              continue;
            }
          }

          logger.info('🔄 Attempting to resume stalled task', {
            taskId: task.id,
            taskTitle: task.title,
            agentId: task.assignedTo.id,
            lastUpdated: task.updatedAt,
            hasSubtasks: subtaskCount > 0,
          });

          // Reload task with full relations for trackingContext and quota updates
          const taskWithRelations = await taskRepo.findOne({
            where: { id: task.id },
            relations: ['assignedTo', 'project', 'project.workspace', 'project.workspace.owner', 'parentTask'],
          });

          if (!taskWithRelations) {
            skippedCount++;
            continue;
          }

          // 🛡️ NEW: Check if this task's project has a stopped/paused workflow execution
          // Don't resume tasks from stopped workflows
          const executionRepo = AppDataSource.getRepository(WorkflowExecution);
          const activeExecution = await executionRepo.findOne({
            where: { projectId: taskWithRelations.project?.id },
            order: { createdAt: 'DESC' }
          });

          if (activeExecution && (activeExecution.status === 'stopped' || activeExecution.status === 'paused')) {
            logger.info('⏭️ Skipping stalled task - workflow is stopped/paused', {
              taskId: task.id,
              taskTitle: task.title,
              workflowStatus: activeExecution.status,
            });
            skippedCount++;
            continue;
          }

          if (!taskWithRelations.assignedTo) {
            logger.warn('⚠️ Cannot resume stalled task - missing assigned agent', {
              taskId: task.id,
              hasTask: !!taskWithRelations,
            });
            skippedCount++;
            continue;
          }

          // 🛡️ DOUBLE-CHECK: Validate parentTaskId again (in case of race condition)
          if (taskWithRelations.parentTaskId) {
            const parentStillExists = await taskRepo.count({
              where: { id: taskWithRelations.parentTaskId },
            });
            
            if (!parentStillExists) {
              logger.warn('⚠️ Parent task deleted during processing - cancelling orphaned subtask', {
                taskId: task.id,
                parentTaskId: taskWithRelations.parentTaskId,
              });
              
              await taskRepo.update(task.id, {
                status: 'cancelled',
                blockedReason: 'Parent task was deleted during recovery.',
                parentTaskId: undefined,
              });
              
              skippedCount++;
              continue;
            }
          }

          // Emit WebSocket event (safe now - parent task existence verified)
          if (taskWithRelations.project?.workspace) {
            emitToWorkspace(taskWithRelations.project.workspace.id, 'task_update', {
              taskId: taskWithRelations.id,
              status: 'in_progress',
              message: 'Resuming stalled task',
            });
          }

          // Resume task execution
          // 🔥 FIX: Use longer timeout for survey and interview tasks (can take up to 20 minutes)
          const isLongRunningTask = taskWithRelations.requiredTool === 'create_ai_survey' || 
                                    taskWithRelations.requiredTool === 'conduct_ai_survey' ||
                                    taskWithRelations.requiredTool === 'conduct_ai_interview';
          
          // Increase timeouts: 20 min for complex tasks, 10 min for regular tasks
          const recoveryTimeout = isLongRunningTask ? 1200000 : 600000;
          
          // 🛡️ FINAL CHECK: Verify task still exists and is not cancelled right before execution
          const finalCheck = await taskRepo.findOne({ where: { id: task.id }, select: ['id', 'status'] });
          if (!finalCheck) {
            logger.info('⚠️ Task was deleted just before recovery execution, skipping', {
              taskId: task.id,
              taskTitle: task.title,
            });
            skippedCount++;
            continue;
          }
          
          // 🛑 Check if task is cancelled or marked in cancelled set
          if (finalCheck.status === 'cancelled' || AgentOrchestrator.cancelledTasks.has(task.id)) {
            logger.info('🛑 Task was cancelled, skipping recovery', {
              taskId: task.id,
              taskTitle: task.title,
              status: finalCheck.status,
            });
            skippedCount++;
            continue;
          }
          
          await RateLimitHandler.executeWithTimeout(
            async () => {
              await agentOrchestrator.runTask(taskWithRelations.assignedTo!.id, taskWithRelations);
            },
            recoveryTimeout,
            `Task resumption timed out for "${taskWithRelations.title}"`
          );

          recoveredCount++;
          logger.info('✅ Stalled task resumed successfully', {
            taskId: task.id,
            taskTitle: task.title,
          });

        } catch (error: any) {
          logger.error('❌ Failed to resume stalled task', {
            taskId: task.id,
            taskTitle: task.title,
            error: error instanceof Error ? error.message : 'Unknown',
          });
          skippedCount++;
        }
      }

      if (recoveredCount > 0 || skippedCount > 0) {
        logger.info('📊 Task recovery check completed', {
          recoveredCount,
          skippedCount,
          totalChecked: totalTasksToCheck,
        });
      }

    } catch (error) {
      logger.error('Error in task recovery check', {
        error: error instanceof Error ? error.message : 'Unknown',
        stack: error instanceof Error ? error.stack : undefined,
      });
    }
  }

  /**
   * Manually trigger recovery check (useful for testing or manual recovery)
   */
  static async manualRecoveryCheck(): Promise<{ recovered: number; skipped: number }> {
    const taskRepo = AppDataSource.getRepository(Task);
    const blockedTasks = await taskRepo.find({
      where: { status: 'blocked' },
      relations: ['assignedTo', 'project', 'project.workspace'],
    });

    let recoveredCount = 0;
    let skippedCount = 0;

    for (const task of blockedTasks) {
      const blockedReason = (task.blockedReason || '').toLowerCase();
      const isNetworkError = RateLimitHandler.isNetworkError({ 
        message: blockedReason,
        code: '',
      });

      if (!isNetworkError || !task.assignedTo) {
        skippedCount++;
        continue;
      }

      try {
        task.status = 'in_progress';
        task.blockedReason = null;
        await taskRepo.save(task);

        // 🔥 FIX: Use longer timeout for survey and interview tasks
        const isLongRunningTask = task.requiredTool === 'create_ai_survey' || 
                                  task.requiredTool === 'conduct_ai_survey' ||
                                  task.requiredTool === 'conduct_ai_interview';
        
        const recoveryTimeout = isLongRunningTask ? 1200000 : 600000;

        await RateLimitHandler.executeWithTimeout(
          async () => {
            await agentOrchestrator.runTask(task.assignedTo!.id, task);
          },
          recoveryTimeout,
          `Task recovery timed out`
        );

        recoveredCount++;
      } catch (error) {
        task.blockedReason = `Recovery failed: ${error instanceof Error ? error.message : 'Unknown'}`;
        await taskRepo.save(task);
      }
    }

    return { recovered: recoveredCount, skipped: skippedCount };
  }
}

