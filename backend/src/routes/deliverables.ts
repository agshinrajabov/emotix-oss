import express, { Response } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { deliverableService } from '../services/DeliverableService';
import { AppDataSource } from '../config/database';
import { Task } from '../models/Task';
import { Deliverable } from '../models/Deliverable';
import { ResearchSource } from '../models/ResearchSource';
import { MasterDeliverableService } from '../services/MasterDeliverableService';
import { logger } from '../config/logger';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { validateUUID } from '../middleware/validateUUID';

const router = express.Router();

/**
 * GET /api/deliverables
 * Get deliverables with optional filtering
 */
router.get('/', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { agentId, workspaceId, projectId } = req.query;

    if (!agentId && !workspaceId && !projectId) {
      res.status(400).json({ error: 'At least one filter (agentId, workspaceId, or projectId) is required' });
      return;
    }

    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    const query = deliverableRepo.createQueryBuilder('deliverable')
      .leftJoinAndSelect('deliverable.task', 'task')
      .leftJoinAndSelect('task.project', 'project')
      .leftJoinAndSelect('project.workspace', 'workspace')
      .orderBy('deliverable.createdAt', 'DESC');

    // Filter by Project ID
    if (projectId) {
      query.andWhere('project.id = :projectId', { projectId });
    }

    // Filter by Agent ID
    if (agentId) {
      query.andWhere('deliverable.generatedById = :agentId', { agentId });
    }

    // Filter by Workspace ID (security check)
    if (workspaceId) {
       query.andWhere('workspace.id = :workspaceId', { workspaceId });
    }
    
    // Security: Only return deliverables from tasks in workspaces owned by user
    // Or where user is a member (if team features exist)
    query.andWhere('workspace.ownerId = :userId', { userId: req.userId });

    const deliverables = await query.getMany();

    res.json({ 
      data: deliverables, 
      meta: { count: deliverables.length } 
    });
  } catch (error) {
    logger.error('Error fetching deliverables list', {
      error: error instanceof Error ? error.message : 'Unknown error',
      query: req.query,
      userId: req.userId,
    });
    res.status(500).json({ 
      error: 'Failed to fetch deliverables',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/deliverables/task/:taskId
 * Get all deliverables for a specific task
 */
router.get('/task/:taskId', validateUUID('taskId'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { taskId } = req.params;

    // Verify task exists and user has access
    const taskRepo = AppDataSource.getRepository(Task);
    const task = await taskRepo.findOne({
      where: { id: taskId },
      relations: ['project', 'project.workspace'],
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    // Check if user owns the workspace
    if (task.project.workspace.ownerId !== req.userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const deliverables = await deliverableService.getByTaskId(taskId);

    // 🔍 Fetch research sources for this task
    const sourceRepo = AppDataSource.getRepository(ResearchSource);
    const researchSources = await sourceRepo.find({
      where: { taskId },
      relations: ['agent'],
      order: { accessedAt: 'DESC' },
    });

    logger.info(`📚 Fetched ${researchSources.length} research sources for task ${taskId}`);

    res.json({ 
      data: deliverables,
      researchSources, // ✅ Include sources in response
      meta: {
        deliverableCount: deliverables.length,
        sourceCount: researchSources.length,
      }
    });
  } catch (error) {
    logger.error('Error fetching deliverables', {
      error: error instanceof Error ? error.message : 'Unknown error',
      taskId: req.params.taskId,
      userId: req.userId,
    });
    res.status(500).json({ 
      error: 'Failed to fetch deliverables',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/deliverables/:id
 * Get a single deliverable by ID
 */
router.get('/:id', validateUUID('id'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const deliverable = await deliverableService.getById(id);

    if (!deliverable) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }

    // Verify user has access
    const taskRepo = AppDataSource.getRepository(Task);
    const task = await taskRepo.findOne({
      where: { id: deliverable.taskId },
      relations: ['project', 'project.workspace'],
    });

    if (!task || task.project.workspace.ownerId !== req.user?.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Increment view count
    await deliverableService.incrementViewCount(id);

    // 🔍 Fetch research sources for this deliverable's task
    const sourceRepo = AppDataSource.getRepository(ResearchSource);
    const researchSources = await sourceRepo.find({
      where: { taskId: deliverable.taskId },
      relations: ['agent'],
      order: { accessedAt: 'DESC' },
    });

    logger.info(`📚 Fetched ${researchSources.length} research sources for deliverable ${id}`);

    // 🔧 FIX: Add deploymentUrl from project.websiteUrl for landing_page deliverables
    // This handles the async timing where AutoDeployAction updates project after deliverable creation
    const deploymentUrl = 
      (deliverable.content as any)?.metadata?.deploymentUrl || 
      (deliverable.type === 'landing_page' && task.project.websiteUrl) ||
      null;

    const responseData = {
      ...deliverable,
      // 🆕 Inject deploymentUrl into root object for frontend to access
      deploymentUrl,
    };

    res.json({ 
      data: responseData,
      researchSources, // ✅ Include sources in response
    });
  } catch (error) {
    logger.error('Error fetching deliverable', {
      error: error instanceof Error ? error.message : 'Unknown error',
      deliverableId: req.params.id,
      userId: req.userId,
    });
    res.status(500).json({ 
      error: 'Failed to fetch deliverable',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/deliverables/:id/download
 * Increment download count
 */
router.post('/:id/download', validateUUID('id'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const deliverable = await deliverableService.getById(id);

    if (!deliverable) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }

    // Verify user has access
    const taskRepo = AppDataSource.getRepository(Task);
    const task = await taskRepo.findOne({
      where: { id: deliverable.taskId },
      relations: ['project', 'project.workspace'],
    });

    if (!task || task.project.workspace.ownerId !== req.userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Increment download count
    await deliverableService.incrementDownloadCount(id);

    res.json({ success: true });
  } catch (error) {
    logger.error('Error recording download', {
      error: error instanceof Error ? error.message : 'Unknown error',
      deliverableId: req.params.id,
      userId: req.userId,
    });
    res.status(500).json({ 
      error: 'Failed to record download',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/deliverables/:id/export/:format
 * Export deliverable in specific format (supports PDF, PPTX, ZIP, SVG, HTML, JSON, etc.)
 */
router.get('/:id/export/:format', validateUUID('id'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id, format } = req.params;

    const deliverable = await deliverableService.getById(id);

    if (!deliverable) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }

    // Verify user has access
    const taskRepo = AppDataSource.getRepository(Task);
    const task = await taskRepo.findOne({
      where: { id: deliverable.taskId },
      relations: ['project', 'project.workspace'],
    });

    if (!task || task.project.workspace.ownerId !== req.userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Check if format is available
    if (!deliverable.display.exportFormats.includes(format as any)) {
      res.status(400).json({ 
        error: 'Export format not available',
        availableFormats: deliverable.display.exportFormats
      });
      return;
    }

    // 🆕 Use ExportService for all formats
    const { ExportService } = await import('../services/ExportService');
    const exportResult = await ExportService.export(deliverable, format);

    if (!exportResult.success) {
      // Try direct content if ExportService fails
      const content = deliverable.content.formats[format as keyof typeof deliverable.content.formats];
      
      if (content) {
        const contentTypes: Record<string, string> = {
          svg: 'image/svg+xml',
          html: 'text/html',
          markdown: 'text/markdown',
          json: 'application/json',
          csv: 'text/csv',
        };
        
        const contentType = contentTypes[format] || 'text/plain';
        const filename = `${deliverable.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.${format}`;
        
        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        
        if (format === 'json') {
          res.json(content);
        } else {
          res.send(content);
        }
        return;
      }

      res.status(400).json({ 
        error: exportResult.error || 'Export failed',
        availableFormats: deliverable.display.exportFormats
      });
      return;
    }

    // Increment download count
    await deliverableService.incrementDownloadCount(id);

    // Send exported content
    res.setHeader('Content-Type', exportResult.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${exportResult.filename}"`);
    
    if (exportResult.buffer) {
      res.send(exportResult.buffer);
    } else {
      res.status(500).json({ error: 'Export produced no content' });
    }

  } catch (error) {
    logger.error('Error exporting deliverable', {
      error: error instanceof Error ? error.message : 'Unknown error',
      deliverableId: req.params.id,
      format: req.params.format,
      userId: req.userId,
    });
    res.status(500).json({ 
      error: 'Failed to export deliverable',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * PATCH /api/deliverables/:id/feature
 * Toggle featured status
 */
router.patch('/:id/feature', validateUUID('id'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    
    const deliverable = await deliverableRepo.findOne({
      where: { id },
      relations: ['task', 'task.project', 'task.project.workspace'],
    });

    if (!deliverable) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }

    // Verify user has access
    if (deliverable.task.project.workspace.ownerId !== req.userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Toggle featured status
    deliverable.isFeatured = !deliverable.isFeatured;
    await deliverableRepo.save(deliverable);

    res.json({ data: deliverable });
  } catch (error) {
    logger.error('Error updating deliverable', {
      error: error instanceof Error ? error.message : 'Unknown error',
      deliverableId: req.params.id,
      userId: req.userId,
    });
    res.status(500).json({
      error: 'Failed to update deliverable',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/deliverables/:id/regenerate
 * Regenerate a single deliverable with fresh AI output
 * Checks credits before regenerating
 */
router.post('/:id/regenerate', validateUUID('id'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const deliverableRepo = AppDataSource.getRepository(Deliverable);

    const deliverable = await deliverableRepo.findOne({
      where: { id },
      relations: ['task', 'task.project', 'task.project.workspace', 'task.assignedTo'],
    });

    if (!deliverable) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }

    // Verify user has access
    if (deliverable.task.project.workspace.ownerId !== req.userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Check credits
    const { CreditService } = await import('../services/CreditService');
    const creditEstimate = await CreditService.estimateTaskCredits(
      deliverable.type,
      req.userId!
    );

    if (!creditEstimate.hasEnoughCredits) {
      res.status(402).json({
        error: 'Insufficient credits',
        message: `Regeneration requires approximately ${creditEstimate.estimatedCredits} credits`,
        code: 'INSUFFICIENT_CREDITS',
        details: {
          required: creditEstimate.estimatedCredits,
          available: creditEstimate.currentBalance,
        },
      });
      return;
    }

    // Extract optional feedback from request body
    const { feedback } = req.body || {};

    // Regenerate the deliverable
    const regeneratedDeliverable = await deliverableService.regenerate(id, {
      userId: req.userId!,
      feedback,
    });

    // Emit WebSocket update
    const workspaceId = deliverable.task.project.workspace.id;
    emitToWorkspace(workspaceId, 'deliverable_regenerated', {
      deliverableId: id,
      taskId: deliverable.task.id,
      projectId: deliverable.task.project.id,
    });

    logger.info('Deliverable regenerated', {
      deliverableId: id,
      type: deliverable.type,
      userId: req.userId,
    });

    res.json({ data: regeneratedDeliverable });
  } catch (error) {
    logger.error('Error regenerating deliverable', {
      error: error instanceof Error ? error.message : 'Unknown error',
      deliverableId: req.params.id,
      userId: req.userId,
    });
    res.status(500).json({
      error: 'Failed to regenerate deliverable',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * DELETE /api/deliverables/master/:taskId
 * Delete MASTER deliverable and optionally all subtask deliverables
 * Query params: ?deleteAll=true to delete all subtask deliverables too
 */
router.delete('/master/:taskId', validateUUID('taskId'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { taskId } = req.params;
    const { deleteAll } = req.query;

    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    const taskRepo = AppDataSource.getRepository(Task);
    
    const task = await taskRepo.findOne({
      where: { id: taskId },
      relations: ['project', 'project.workspace'],
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    // Verify user has access
    if (task.project?.workspace?.ownerId !== req.userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const workspaceId = task.project.workspace.id;
    let deletedCount = 0;

    // ✅ FIX: Delete ALL deliverables for this task (parent task level)
    // This includes master deliverables AND any direct deliverables
    const taskDeliverables = await deliverableRepo.find({
      where: { taskId },
    });

    if (taskDeliverables.length > 0) {
      await deliverableRepo.remove(taskDeliverables);
      deletedCount += taskDeliverables.length;
      logger.info('🗑️ Parent task deliverables deleted', {
        taskId,
        deliverableCount: taskDeliverables.length,
        deliverableIds: taskDeliverables.map(d => d.id),
        userId: req.userId,
      });
    }

    // If deleteAll=true, delete all subtask deliverables
    if (deleteAll === 'true') {
      const subtasks = await taskRepo.find({
        where: { parentTaskId: taskId },
      });

      const subtaskIds = subtasks.map(st => st.id);
      if (subtaskIds.length > 0) {
        const { In } = await import('typeorm');
        const result = await deliverableRepo.delete({
          taskId: In(subtaskIds),
        });
        deletedCount += result.affected || 0;
        logger.info('🗑️ All subtask deliverables deleted', {
          taskId,
          subtaskCount: subtaskIds.length,
          deliverablesDeleted: result.affected,
          userId: req.userId,
        });
      }
    }

    // Emit WebSocket event
    emitToWorkspace(workspaceId, 'deliverables_deleted', {
      taskId,
      deletedCount,
      deleteAll: deleteAll === 'true',
    });

    res.json({
      success: true,
      message: `Deleted ${deletedCount} deliverable(s)`,
      deletedCount,
    });
  } catch (error) {
    logger.error('Delete master deliverable error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      taskId: req.params.taskId,
      userId: req.userId,
    });
    res.status(500).json({ 
      error: 'Failed to delete deliverables',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * DELETE /api/deliverables/:id
 * Delete a single deliverable
 */
router.delete('/:id', validateUUID('id'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    
    const deliverable = await deliverableRepo.findOne({
      where: { id },
      relations: ['task', 'task.project', 'task.project.workspace'],
    });

    if (!deliverable) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }

    // Verify user has access
    if (deliverable.task.project.workspace.ownerId !== req.userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const workspaceId = deliverable.task.project.workspace.id;
    const taskId = deliverable.task.id;
    const parentTaskId = deliverable.task.parentTaskId;

    // Cascade delete: if this is a master deliverable, delete all children first
    if (deliverable.isMaster) {
      const children = await deliverableRepo.find({
        where: { parentDeliverableId: id },
      });

      if (children.length > 0) {
        await deliverableRepo.remove(children);
        logger.info('🗑️ Cascade-deleted child deliverables', {
          masterDeliverableId: id,
          childCount: children.length,
          childIds: children.map(c => c.id),
        });
      }
    }

    // Delete deliverable
    await deliverableRepo.remove(deliverable);

    logger.info('🗑️ Deliverable deleted', {
      deliverableId: id,
      taskId,
      workspaceId,
      userId: req.userId,
    });

    // ✅ FIX: Regenerate master report if this deliverable belongs to a subtask
    if (parentTaskId) {
      try {
        const masterService = new MasterDeliverableService();
        await masterService.createOrUpdateMasterDeliverable(parentTaskId);
        logger.info('📦 Master deliverable regenerated after deletion', {
          parentTaskId,
          deletedDeliverableId: id,
        });
      } catch (masterError) {
        logger.warn('⚠️ Failed to regenerate master deliverable after deletion', {
          error: masterError instanceof Error ? masterError.message : 'Unknown error',
          parentTaskId,
        });
        // Don't fail the delete operation if master regeneration fails
      }
    }

    // Emit WebSocket event
    emitToWorkspace(workspaceId, 'deliverable_deleted', {
      deliverableId: id,
      taskId,
    });

    res.json({ 
      success: true, 
      message: 'Deliverable deleted successfully' 
    });
  } catch (error) {
    logger.error('Delete deliverable error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      deliverableId: req.params.id,
      userId: req.userId,
    });
    res.status(500).json({ 
      error: 'Failed to delete deliverable',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/deliverables/:id/feedback
 * Submit user feedback (thumbs up/down + optional comment) for a deliverable
 */
router.post('/:id/feedback', validateUUID('id'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { rating, comment } = req.body;

    // Validate rating
    if (!rating || !['positive', 'negative'].includes(rating)) {
      res.status(400).json({ error: 'Invalid rating. Must be "positive" or "negative".' });
      return;
    }

    const deliverableRepo = AppDataSource.getRepository(Deliverable);

    const deliverable = await deliverableRepo.findOne({
      where: { id },
      relations: ['task', 'task.project', 'task.project.workspace', 'task.assignedTo'],
    });

    if (!deliverable) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }

    // Verify user has access
    if (deliverable.task.project.workspace.ownerId !== req.userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Append to humanReviewsApplied
    const existingReviews = (deliverable as any).humanReviewsApplied || [];
    const newReview = {
      reviewerNote: comment || (rating === 'positive' ? 'Helpful' : 'Not helpful'),
      appliedAt: new Date().toISOString(),
      rating,
      userId: req.userId,
    };
    (deliverable as any).humanReviewsApplied = [...existingReviews, newReview];
    await deliverableRepo.save(deliverable);

    // Async: Learn from feedback via MemoryService (non-blocking)
    if (deliverable.task.assignedTo) {
      import('../services/MemoryService').then(({ MemoryService }) => {
        MemoryService.learnFromFeedback({
          agent: deliverable.task.assignedTo!,
          workspace: deliverable.task.project.workspace,
          task: deliverable.task,
          approved: rating === 'positive',
          feedback: comment || `User rated deliverable "${deliverable.title}" as ${rating}`,
        }).catch(err => {
          logger.warn('⚠️ Failed to store feedback in MemoryService', {
            error: err instanceof Error ? err.message : 'Unknown',
          });
        });
      }).catch(() => {
        // MemoryService import failed, non-critical
      });
    }

    // Emit WebSocket event
    const workspaceId = deliverable.task.project.workspace.id;
    emitToWorkspace(workspaceId, 'deliverable_feedback', {
      deliverableId: id,
      taskId: deliverable.task.id,
      rating,
      userId: req.userId,
    });

    logger.info('Deliverable feedback received', {
      deliverableId: id,
      rating,
      hasComment: !!comment,
      userId: req.userId,
    });

    res.json({ success: true, message: 'Feedback submitted successfully' });
  } catch (error) {
    logger.error('Error submitting deliverable feedback', {
      error: error instanceof Error ? error.message : 'Unknown error',
      deliverableId: req.params.id,
      userId: req.userId,
    });
    res.status(500).json({
      error: 'Failed to submit feedback',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/deliverables/:id/sections/:sectionId/regenerate
 * Regenerate a single section of a deliverable
 */
router.post('/:id/sections/:sectionId/regenerate', validateUUID('id', 'sectionId'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id, sectionId } = req.params;
    const { feedback } = req.body;

    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    const deliverable = await deliverableRepo.findOne({
      where: { id },
      relations: ['task', 'task.project', 'task.project.workspace'],
    });

    if (!deliverable) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }

    const structuredSections = deliverable.content?.data?.structuredSections;
    if (!structuredSections || !Array.isArray(structuredSections)) {
      res.status(400).json({ error: 'Deliverable does not have structured sections' });
      return;
    }

    const sectionIndex = structuredSections.findIndex((s: any) => s.id === sectionId);
    if (sectionIndex === -1) {
      res.status(404).json({ error: 'Section not found' });
      return;
    }

    const section = structuredSections[sectionIndex];

    // 💰 CREDIT CHECK: Verify credits before section regeneration
    const { CreditService } = await import('../services/CreditService');
    const workspaceId = deliverable.task.project.workspace?.id;
    const userId = deliverable.task.project.workspace?.ownerId;

    if (userId) {
      const creditEstimate = await CreditService.estimateTaskCredits('chat_message', userId);
      if (!creditEstimate.hasEnoughCredits) {
        res.status(402).json({
          error: 'Insufficient credits',
          message: `You need credits to regenerate this section.`,
          required: creditEstimate.estimatedCredits,
          available: creditEstimate.currentBalance,
        });
        return;
      }
    }

    // Use AI to regenerate just this section
    const { UnifiedAIService } = await import('../framework/integration/UnifiedAIService');
    const response = await UnifiedAIService.complete({
      taskTitle: `Regenerate section: ${section.heading}`,
      taskDescription: `Regenerate the "${section.heading}" section of a professional document`,
      workspaceId,
      taskId: deliverable.taskId,
      systemPrompt: `You are an AI writing assistant. Regenerate ONLY the specified section of a professional document. Return the improved content as plain text (no JSON wrapping). Maintain the same topic and scope but improve quality, specificity, and actionability.`,
      userPrompt: `
SECTION TO REGENERATE: "${section.heading}"
CURRENT CONTENT: ${section.content}
${feedback ? `USER FEEDBACK: ${feedback}` : ''}
${deliverable.task?.title ? `DOCUMENT CONTEXT: ${deliverable.task.title}` : ''}

Regenerate this section with improved content. Return ONLY the new section content as text.`,
      priority: 'quality',
      temperature: 0.7,
    });

    // Update the section
    structuredSections[sectionIndex] = {
      ...section,
      content: response.content || section.content,
      regeneratedAt: new Date().toISOString(),
    };

    // Update deliverable
    deliverable.content = {
      ...deliverable.content,
      data: {
        ...deliverable.content.data,
        structuredSections,
      },
    };
    deliverable.updatedAt = new Date();
    await deliverableRepo.save(deliverable);

    logger.info('✅ Section regenerated successfully', {
      deliverableId: id,
      sectionId,
      sectionHeading: section.heading,
    });

    res.json({ data: deliverable });
  } catch (error) {
    logger.error('❌ Failed to regenerate section', {
      deliverableId: req.params.id,
      sectionId: req.params.sectionId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to regenerate section' });
  }
});

/**
 * PATCH /api/deliverables/:id/sections/:sectionId
 * Update a single section's content (inline editing)
 */
router.patch('/:id/sections/:sectionId', validateUUID('id', 'sectionId'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id, sectionId } = req.params;
    const { content } = req.body;

    if (!content || typeof content !== 'string') {
      res.status(400).json({ error: 'Content is required and must be a string' });
      return;
    }

    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    const deliverable = await deliverableRepo.findOne({ where: { id } });

    if (!deliverable) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }

    const structuredSections = deliverable.content?.data?.structuredSections;
    if (!structuredSections || !Array.isArray(structuredSections)) {
      res.status(400).json({ error: 'Deliverable does not have structured sections' });
      return;
    }

    const sectionIndex = structuredSections.findIndex((s: any) => s.id === sectionId);
    if (sectionIndex === -1) {
      res.status(404).json({ error: 'Section not found' });
      return;
    }

    // Update section content
    structuredSections[sectionIndex] = {
      ...structuredSections[sectionIndex],
      content,
      editedAt: new Date().toISOString(),
    };

    // Regenerate full HTML from updated sections
    const updatedHtml = structuredSections
      .map((s: any) => `<div id="section-${s.id}"><h2>${s.heading}</h2>${s.content}</div>`)
      .join('\n');

    deliverable.content = {
      ...deliverable.content,
      data: {
        ...deliverable.content.data,
        structuredSections,
      },
      formats: {
        ...deliverable.content.formats,
        html: updatedHtml,
      },
    };
    deliverable.updatedAt = new Date();
    await deliverableRepo.save(deliverable);

    logger.info('✅ Section updated via inline edit', {
      deliverableId: id,
      sectionId,
    });

    res.json({ data: deliverable });
  } catch (error) {
    logger.error('❌ Failed to update section', {
      deliverableId: req.params.id,
      sectionId: req.params.sectionId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to update section' });
  }
});

/**
 * GET /api/deliverables/:id/versions
 * List all versions of a deliverable
 */
router.get('/:id/versions', validateUUID('id'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { DeliverableVersion } = await import('../models/DeliverableVersion');
    const versionRepo = AppDataSource.getRepository(DeliverableVersion);

    const versions = await versionRepo.find({
      where: { deliverableId: id },
      order: { version: 'DESC' },
      select: ['id', 'version', 'changeType', 'changeDescription', 'changedBy', 'createdAt'],
    });

    res.json({ data: versions });
  } catch (error) {
    logger.error('❌ Failed to get versions', {
      deliverableId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to get version history' });
  }
});

/**
 * GET /api/deliverables/:id/versions/:versionId
 * Get full content of a specific version
 */
router.get('/:id/versions/:versionId', validateUUID('id', 'versionId'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id, versionId } = req.params;
    const { DeliverableVersion } = await import('../models/DeliverableVersion');
    const versionRepo = AppDataSource.getRepository(DeliverableVersion);

    const version = await versionRepo.findOne({
      where: { id: versionId, deliverableId: id },
    });

    if (!version) {
      res.status(404).json({ error: 'Version not found' });
      return;
    }

    res.json({ data: version });
  } catch (error) {
    logger.error('❌ Failed to get version', {
      deliverableId: req.params.id,
      versionId: req.params.versionId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to get version' });
  }
});

/**
 * POST /api/deliverables/:id/versions/:versionId/revert
 * Revert a deliverable to a previous version
 */
router.post('/:id/versions/:versionId/revert', validateUUID('id', 'versionId'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id, versionId } = req.params;
    const { DeliverableVersion } = await import('../models/DeliverableVersion');
    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    const versionRepo = AppDataSource.getRepository(DeliverableVersion);

    const deliverable = await deliverableRepo.findOne({ where: { id } });
    if (!deliverable) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }

    const version = await versionRepo.findOne({
      where: { id: versionId, deliverableId: id },
    });
    if (!version) {
      res.status(404).json({ error: 'Version not found' });
      return;
    }

    // Create snapshot of current state before reverting
    const latestVersion = await versionRepo
      .createQueryBuilder('v')
      .where('v.deliverableId = :deliverableId', { deliverableId: id })
      .orderBy('v.version', 'DESC')
      .getOne();

    const newVersionNum = (latestVersion?.version || 0) + 1;
    const revertSnapshot = versionRepo.create({
      deliverableId: id,
      version: newVersionNum,
      content: deliverable.content,
      changeType: 'edited',
      changeDescription: `Reverted to version ${version.version}`,
      changedBy: req.user?.id || null,
    });
    await versionRepo.save(revertSnapshot);

    // Apply the old version's content
    deliverable.content = version.content;
    deliverable.updatedAt = new Date();
    await deliverableRepo.save(deliverable);

    logger.info('✅ Deliverable reverted to previous version', {
      deliverableId: id,
      revertedToVersion: version.version,
      newVersion: newVersionNum,
    });

    res.json({ data: deliverable });
  } catch (error) {
    logger.error('❌ Failed to revert version', {
      deliverableId: req.params.id,
      versionId: req.params.versionId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to revert version' });
  }
});

export default router;

