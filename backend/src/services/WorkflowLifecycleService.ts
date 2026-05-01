import { logger } from '../config/logger';
import { Deliverable, DeliverableType } from '../models/Deliverable';
import { LifecycleAction, AutoDeployAction } from '../toolkit/LifecycleActions';
import { emitToWorkspace } from '../websocket/WebSocketService';

/**
 * 🔄 WorkflowLifecycleService
 * 
 * Central engine for post-deliverable automation.
 * This service monitors deliverable creation and triggers appropriate actions
 * based on the type and content of the deliverable.
 */
export class WorkflowLifecycleService {
  private static instance: WorkflowLifecycleService;
  private actions: Map<DeliverableType, LifecycleAction[]> = new Map();

  private constructor() {
    this.registerDefaultActions();
  }

  static getInstance(): WorkflowLifecycleService {
    if (!WorkflowLifecycleService.instance) {
      WorkflowLifecycleService.instance = new WorkflowLifecycleService();
    }
    return WorkflowLifecycleService.instance;
  }

  /**
   * Register default system-wide actions
   */
  private registerDefaultActions() {
    // 🌐 Auto-deploy landing pages
    this.registerAction('landing_page', new AutoDeployAction());
    
    // 🌐 Auto-deploy multi-page websites
    this.registerAction('multi_page_website', new AutoDeployAction());
    
    // Add more mappings here in the future
    // e.g., 'email_template' -> [new SendTestEmailAction()]
    // e.g., 'research_report' -> [new SummarizeForSlackAction()]
  }

  /**
   * Register a custom action for a deliverable type
   */
  registerAction(type: DeliverableType, action: LifecycleAction) {
    const typeActions = this.actions.get(type) || [];
    typeActions.push(action);
    this.actions.set(type, typeActions);
  }

  /**
   * ⚡ Main Hook: Triggered when a new deliverable is created
   */
  async onDeliverableCreated(deliverable: Deliverable): Promise<void> {
    const typeActions = this.actions.get(deliverable.type as DeliverableType);
    
    if (!typeActions || typeActions.length === 0) {
      return;
    }

    logger.info('🔄 Deliverable lifecycle trigger', { 
      type: deliverable.type, 
      actionCount: typeActions.length 
    });

    // Execute actions in background (don't block the caller)
    for (const action of typeActions) {
      action.execute(deliverable).catch(err => {
        logger.error(`❌ Lifecycle action ${action.name} failed`, { 
          error: err.message,
          deliverableId: deliverable.id
        });
      });
    }
  }
  /**
   * ⚡ Hook: Triggered after a deliverable is auto-reviewed
   * Emits quality_suggestion WebSocket event for low-scoring deliverables
   */
  async onDeliverableReviewed(
    deliverable: Deliverable,
    review: { score: number; level: string; improvements: string[] }
  ): Promise<void> {
    if (review.score >= 60) {
      return; // Only surface suggestions for low-quality deliverables
    }

    logger.info('⚠️ Low quality deliverable detected, emitting suggestion', {
      deliverableId: deliverable.id,
      score: review.score,
      level: review.level,
    });

    try {
      const { AppDataSource } = await import('../config/database');
      const { Task } = await import('../models/Task');
      const taskRepo = AppDataSource.getRepository(Task);

      const task = await taskRepo.findOne({
        where: { id: deliverable.task?.id || (deliverable as any).taskId },
        relations: ['project', 'project.workspace'],
      });

      if (task?.project?.workspace) {
        emitToWorkspace(task.project.workspace.id, 'quality_suggestion', {
          deliverableId: deliverable.id,
          taskId: task.id,
          score: review.score,
          level: review.level,
          improvements: review.improvements.slice(0, 3),
          message: `Deliverable "${deliverable.title}" scored ${review.score}/100. Consider regenerating with feedback.`,
        });
      }
    } catch (error) {
      logger.warn('⚠️ Failed to emit quality suggestion', {
        deliverableId: deliverable.id,
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }
}

export const workflowLifecycleService = WorkflowLifecycleService.getInstance();
