/**
 * 🛡️ AgentAction Service
 * 
 * Centralized service for saving AgentAction records with robust error handling
 * and retry mechanisms. Ensures AgentAction logging never fails task execution.
 * 
 * Features:
 * - Automatic entity validation and loading
 * - Retry mechanism with exponential backoff
 * - Graceful degradation (nullable foreign keys)
 * - Comprehensive error logging
 * - Background retry queue for failed saves
 */

import { AppDataSource } from '../config/database';
import { AgentAction } from '../models/AgentAction';
import { Agent as AgentModel } from '../models/Agent';
import { Workspace } from '../models/Workspace';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { logger } from '../config/logger';
import { PlanConfigService } from './PlanConfigService';

export interface AgentActionData {
  agentId: string;
  workspaceId: string;
  taskId: string;
  projectId?: string | null;
  actionType: string;
  actionName: string;
  inputData?: any;
  outputData?: any;
  durationMs: number;
  tokensUsed?: number;
  cost?: number;
  status: 'completed' | 'failed' | 'blocked';
  errorMessage?: string;
}

interface RetryQueueItem {
  data: AgentActionData;
  attempts: number;
  lastAttempt: number;
}

/**
 * In-memory retry queue for failed AgentAction saves
 * Items are retried on next save attempt or after 5 minutes
 */
const retryQueue: RetryQueueItem[] = [];

/**
 * Retry delay in milliseconds (exponential backoff)
 */
const RETRY_DELAY_MS = 2000;

/**
 * 🛡️ PRODUCTION: Centralized AgentAction saving service
 */
export class AgentActionService {
  /**
   * Get max retry attempts based on workspace plan
   */
  private static async getMaxRetries(workspaceId: string): Promise<number> {
    try {
      const workspaceRepo = AppDataSource.getRepository(Workspace);
      const workspace = await workspaceRepo.findOne({
        where: { id: workspaceId },
        relations: ['owner'],
      });
      
      if (workspace?.owner?.id) {
        const limits = await PlanConfigService.getLimitsForUser(workspace.owner.id, workspaceId);
        return limits.maxAgentActionRetries;
      }
    } catch (error) {
      logger.debug('Could not get plan-based retry limit', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
    
    return 3; // Default fallback
  }

  /**
   * Save AgentAction with automatic retry and graceful degradation
   * Also processes retry queue opportunistically
   */
  static async saveAction(data: AgentActionData): Promise<AgentAction | null> {
    // 🔥 PRODUCTION: Process retry queue opportunistically (whenever we save an action)
    // This helps recover from transient failures faster
    await this.processRetryQueue().catch(err => {
      logger.warn('⚠️ Error processing retry queue (non-critical)', {
        error: err instanceof Error ? err.message : 'Unknown',
      });
    });

    try {
      return await this.attemptSave(data);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown';
      
      // 🛑 Stop retry loop if entities are missing (permanent failure)
      if (errorMessage.includes('Required entities not found') || 
          errorMessage.includes('entity not found')) {
        logger.warn('❌ Skipping AgentAction save - entities missing (permanent)', {
           agentId: data.agentId,
           taskId: data.taskId,
           error: errorMessage
        });
        return null;
      }

      logger.warn('⚠️ Initial AgentAction save failed, adding to retry queue', {
        agentId: data.agentId,
        taskId: data.taskId,
        error: errorMessage,
      });

      // Add to retry queue for background retry
      retryQueue.push({
        data,
        attempts: 0,
        lastAttempt: Date.now(),
      });

      // Don't try fallback immediately - let retry queue handle it
      // Fallback only works if foreign keys are nullable, which Agent/Workspace are not
      return null;
    }
  }

  /**
   * Attempt to save AgentAction with full entity validation
   */
  private static async attemptSave(data: AgentActionData): Promise<AgentAction> {
    // Step 1: Validate and load all required entities
    const entities = await this.loadEntities(data);
    
    // 🔥 PRODUCTION: Detailed diagnostic logging for entity loading failures
    if (!entities.agent) {
      logger.error('❌ Agent entity not found for AgentAction', {
        agentId: data.agentId,
        taskId: data.taskId,
        workspaceId: data.workspaceId,
        note: 'Agent may have been deleted or ID is invalid',
      });
    }
    
    if (!entities.workspace) {
      logger.error('❌ Workspace entity not found for AgentAction', {
        workspaceId: data.workspaceId,
        agentId: data.agentId,
        taskId: data.taskId,
        note: 'Workspace may have been deleted or ID is invalid',
      });
    }
    
    if (!entities.task) {
      logger.error('❌ Task entity not found for AgentAction', {
        taskId: data.taskId,
        agentId: data.agentId,
        workspaceId: data.workspaceId,
        note: 'Task may have been deleted or ID is invalid',
      });
    }
    
    if (!entities.agent || !entities.workspace || !entities.task) {
      const missingEntities = [];
      if (!entities.agent) missingEntities.push('agent');
      if (!entities.workspace) missingEntities.push('workspace');
      if (!entities.task) missingEntities.push('task');
      
      throw new Error(`Required entities not found for AgentAction: ${missingEntities.join(', ')}`);
    }

    // Step 2: Create and save AgentAction
    const actionRepository = AppDataSource.getRepository(AgentAction);
    
    const action = actionRepository.create({
      agent: entities.agent,
      workspace: entities.workspace,
      project: entities.project || null,
      task: entities.task,
      actionType: data.actionType,
      actionName: data.actionName,
      inputData: data.inputData || {},
      outputData: data.outputData || {},
      durationMs: data.durationMs,
      tokensUsed: data.tokensUsed || 0,
      cost: data.cost || 0,
      status: data.status,
      errorMessage: data.errorMessage || null,
    });

    return await actionRepository.save(action);
  }

  /**
   * Load and validate all entities required for AgentAction
   * Uses parallel queries for better performance
   */
  private static async loadEntities(data: AgentActionData): Promise<{
    agent: AgentModel | null;
    workspace: Workspace | null;
    task: Task | null;
    project: Project | null;
  }> {
    // 🔥 PRODUCTION: Parallel entity loading for better performance
    const [agent, workspace, task, project] = await Promise.all([
      AppDataSource.getRepository(AgentModel).findOne({ 
        where: { id: data.agentId },
        relations: ['workspace'],
      }).catch(() => null), // Gracefully handle errors
      AppDataSource.getRepository(Workspace).findOne({ 
        where: { id: data.workspaceId },
      }).catch(() => null),
      AppDataSource.getRepository(Task).findOne({ 
        where: { id: data.taskId },
        relations: ['project', 'project.workspace'],
      }).catch(() => null),
      data.projectId 
        ? AppDataSource.getRepository(Project).findOne({ 
            where: { id: data.projectId },
            relations: ['workspace'],
          }).catch(() => null)
        : Promise.resolve(null),
    ]);

    return { agent, workspace, task, project };
  }

  /**
   * Process retry queue (called periodically or on next save attempt)
   * Also processes queue when saveAction is called (opportunistic retry)
   */
  static async processRetryQueue(): Promise<void> {
    if (retryQueue.length === 0) return;

    const now = Date.now();
    
    // ✅ DYNAMIC: Get max retries for each workspace (cache for performance)
    const maxRetriesCache = new Map<string, number>();
    const getMaxRetriesForItem = async (workspaceId: string): Promise<number> => {
      if (maxRetriesCache.has(workspaceId)) {
        return maxRetriesCache.get(workspaceId)!;
      }
      const maxRetries = await this.getMaxRetries(workspaceId);
      maxRetriesCache.set(workspaceId, maxRetries);
      return maxRetries;
    };
    
    const itemsToRetry: RetryQueueItem[] = [];
    for (const item of retryQueue) {
      const maxRetries = await getMaxRetriesForItem(item.data.workspaceId);
      if (now - item.lastAttempt >= RETRY_DELAY_MS && item.attempts < maxRetries) {
        itemsToRetry.push(item);
      }
    }

    if (itemsToRetry.length === 0) return;

    logger.info(`🔄 Processing AgentAction retry queue: ${itemsToRetry.length} items`, {
      totalQueueSize: retryQueue.length,
      itemsToRetry: itemsToRetry.length,
    });

    for (const item of itemsToRetry) {
      try {
        item.attempts++;
        item.lastAttempt = now;

        await this.attemptSave(item.data);
        
        // Success - remove from queue
        const index = retryQueue.indexOf(item);
        if (index > -1) {
          retryQueue.splice(index, 1);
        }

        logger.info('✅ Retried AgentAction save successfully', {
          agentId: item.data.agentId,
          taskId: item.data.taskId,
          attempts: item.attempts,
        });
      } catch (error) {
        const maxRetries = await getMaxRetriesForItem(item.data.workspaceId);
        
        if (item.attempts >= maxRetries) {
          // Max retries reached - remove from queue and log
          const index = retryQueue.indexOf(item);
          if (index > -1) {
            retryQueue.splice(index, 1);
          }

          logger.error('❌ AgentAction save failed after max retries - entities may not exist', {
            agentId: item.data.agentId,
            taskId: item.data.taskId,
            workspaceId: item.data.workspaceId,
            projectId: item.data.projectId,
            attempts: item.attempts,
            maxRetries,
            error: error instanceof Error ? error.message : 'Unknown',
            note: 'This usually means the agent, workspace, or task was deleted before the action could be saved',
          });

          // Don't try fallback - Agent and Workspace are required (not nullable)
          // Just log the failure and move on
        } else {
          logger.debug('⏳ AgentAction retry scheduled', {
            agentId: item.data.agentId,
            taskId: item.data.taskId,
            attempts: item.attempts,
            nextRetryIn: `${RETRY_DELAY_MS}ms`,
          });
        }
      }
    }
  }

  /**
   * Get retry queue status (for monitoring)
   */
  static getRetryQueueStatus(): { queueLength: number; items: Array<{ agentId: string; taskId: string; attempts: number }> } {
    return {
      queueLength: retryQueue.length,
      items: retryQueue.map(item => ({
        agentId: item.data.agentId,
        taskId: item.data.taskId,
        attempts: item.attempts,
      })),
    };
  }
}

/**
 * Start background retry processor (runs every 5 minutes)
 */
let retryInterval: NodeJS.Timeout | null = null;

export function startAgentActionRetryProcessor(): void {
  if (retryInterval) return; // Already running

  retryInterval = setInterval(async () => {
    try {
      await AgentActionService.processRetryQueue();
    } catch (error) {
      logger.error('❌ Error processing AgentAction retry queue', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }, 5 * 60 * 1000); // 5 minutes

  logger.info('✅ AgentAction retry processor started');
}

export function stopAgentActionRetryProcessor(): void {
  if (retryInterval) {
    clearInterval(retryInterval);
    retryInterval = null;
    logger.info('🛑 AgentAction retry processor stopped');
  }
}

