/**
 * Context Injector
 * 
 * GUARANTEED CONTEXT - No more "context not found" errors!
 * 
 * Philosophy:
 * - Every tool execution MUST have complete context
 * - Context is validated before execution
 * - Context is inherited from parent tasks
 * - Context can be serialized for async execution
 */

import { logger } from '../../config/logger';
import { AppDataSource } from '../../config/database';
import { Agent } from '../../models/Agent';
import { Task } from '../../models/Task';
import { ToolExecutionContext } from './types/ToolDefinition';
import * as crypto from 'crypto';

export class ContextInjector {
  private static contextStore: Map<string, ToolExecutionContext> = new Map();

  /**
   * Create execution context from task
   * GUARANTEED to have all required fields
   */
  static async createContext(
    task: Task,
    agent: Agent,
    options?: {
      parentTaskId?: string;
      timeoutMs?: number;
      retryCount?: number;
    }
  ): Promise<ToolExecutionContext> {
    // Ensure task has full relations loaded
    const taskRepo = AppDataSource.getRepository(Task);
    const fullTask = await taskRepo.findOne({
      where: { id: task.id },
      relations: ['project', 'project.workspace', 'project.workspace.owner', 'assignedTo'],
    });

    if (!fullTask) {
      throw new Error(`Task not found: ${task.id}`);
    }

    // Ensure agent has full relations loaded
    const agentRepo = AppDataSource.getRepository(Agent);
    const fullAgent = await agentRepo.findOne({
      where: { id: agent.id },
      relations: ['workspace', 'workspace.owner', 'personalityTraits'],
    });

    if (!fullAgent) {
      throw new Error(`Agent not found: ${agent.id}`);
    }

    // Get workspace
    const workspace = fullTask.project?.workspace || fullAgent.workspace;
    if (!workspace) {
      throw new Error(`Workspace not found for task ${task.id}`);
    }

    // Create execution context
    const context: ToolExecutionContext = {
      task: fullTask,
      agent: fullAgent,
      workspace,
      parentTaskId: options?.parentTaskId,
      isSubtask: !!options?.parentTaskId,
      userId: workspace.owner?.id || workspace.ownerId,
      
      // Execution metadata
      executionId: crypto.randomUUID(),
      startTime: new Date(),
      timeoutMs: options?.timeoutMs || 120000, // default 2 min
      retryCount: options?.retryCount || 0,
      
      // Cost tracking (will be populated by cost engine)
      estimatedCost: undefined,
      budgetRemaining: undefined,
    };

    // Store context for retrieval
    this.contextStore.set(context.executionId, context);

    logger.info('✅ Created execution context', {
      executionId: context.executionId,
      taskId: fullTask.id,
      agentId: fullAgent.id,
      workspaceId: workspace.id,
      isSubtask: context.isSubtask,
    });

    return context;
  }

  /**
   * Get context by execution ID
   */
  static getContext(executionId: string): ToolExecutionContext | null {
    return this.contextStore.get(executionId) || null;
  }

  /**
   * Validate context - ensure all required fields are present
   */
  static validateContext(context: ToolExecutionContext): { valid: boolean; error?: string } {
    if (!context.task) {
      return { valid: false, error: 'Missing task in context' };
    }

    if (!context.agent) {
      return { valid: false, error: 'Missing agent in context' };
    }

    if (!context.workspace) {
      return { valid: false, error: 'Missing workspace in context' };
    }

    if (!context.userId) {
      return { valid: false, error: 'Missing userId in context' };
    }

    if (!context.executionId) {
      return { valid: false, error: 'Missing executionId in context' };
    }

    // Validate relations are loaded
    if (!context.task.project?.workspace) {
      return { valid: false, error: 'Task missing project.workspace relation' };
    }

    if (!context.agent.workspace) {
      return { valid: false, error: 'Agent missing workspace relation' };
    }

    return { valid: true };
  }

  /**
   * Update context with cost information
   */
  static updateCostInfo(
    executionId: string,
    estimatedCost: number,
    budgetRemaining: number
  ): void {
    const context = this.contextStore.get(executionId);
    if (context) {
      context.estimatedCost = estimatedCost;
      context.budgetRemaining = budgetRemaining;
    }
  }

  /**
   * Clean up old contexts (garbage collection)
   */
  static cleanup(maxAgeMinutes: number = 60): void {
    const now = new Date().getTime();
    const maxAgeMs = maxAgeMinutes * 60 * 1000;

    let cleanedCount = 0;
    for (const [executionId, context] of this.contextStore.entries()) {
      const age = now - context.startTime.getTime();
      if (age > maxAgeMs) {
        this.contextStore.delete(executionId);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      logger.info(`🧹 Cleaned up ${cleanedCount} old execution contexts`);
    }
  }

  /**
   * Serialize context for async execution (future: queue systems)
   */
  static serializeContext(context: ToolExecutionContext): string {
    return JSON.stringify({
      taskId: context.task.id,
      agentId: context.agent.id,
      workspaceId: context.workspace.id,
      parentTaskId: context.parentTaskId,
      executionId: context.executionId,
      startTime: context.startTime.toISOString(),
      timeoutMs: context.timeoutMs,
      retryCount: context.retryCount,
    });
  }

  /**
   * Deserialize context from string
   */
  static async deserializeContext(serialized: string): Promise<ToolExecutionContext> {
    const data = JSON.parse(serialized);

    // Reload task and agent from database
    const taskRepo = AppDataSource.getRepository(Task);
    const task = await taskRepo.findOne({
      where: { id: data.taskId },
      relations: ['project', 'project.workspace', 'project.workspace.owner', 'assignedTo'],
    });

    if (!task) {
      throw new Error(`Task not found: ${data.taskId}`);
    }

    const agentRepo = AppDataSource.getRepository(Agent);
    const agent = await agentRepo.findOne({
      where: { id: data.agentId },
      relations: ['workspace', 'workspace.owner', 'personalityTraits'],
    });

    if (!agent) {
      throw new Error(`Agent not found: ${data.agentId}`);
    }

    return this.createContext(task, agent, {
      parentTaskId: data.parentTaskId,
      timeoutMs: data.timeoutMs,
      retryCount: data.retryCount,
    });
  }
}

// Auto-cleanup old contexts every 10 minutes
setInterval(() => {
  ContextInjector.cleanup(60);
}, 10 * 60 * 1000);

