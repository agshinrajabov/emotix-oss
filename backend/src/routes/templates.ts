/**
 * Template Routes - API endpoints for template marketplace
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { Router, Response } from 'express';
import { templateMarketplaceService, CreateTemplateInput, UpdateTemplateInput } from '../services/marketplace';
import { TemplateCategory } from '../models/ReportTemplate';
import { authenticate, AuthRequest } from '../middleware/auth';
import { logger } from '../config/logger';

const router = Router();

// All routes require authentication
router.use(authenticate);

// =============================================================================
// WORKSPACE TEMPLATES
// =============================================================================

/**
 * GET /api/templates/workspace/:workspaceId
 * List templates for a workspace
 */
router.get('/workspace/:workspaceId', async (req: AuthRequest, res: Response): Promise<void> => {
  const { workspaceId } = req.params;
  const { category, query, tags, limit, offset } = req.query;

  try {
    const templates = await templateMarketplaceService.getTemplatesForWorkspace(
      workspaceId,
      {
        category: category as TemplateCategory | undefined,
        query: query as string | undefined,
        tags: tags ? (tags as string).split(',') : undefined,
        limit: limit ? parseInt(limit as string, 10) : 50,
        offset: offset ? parseInt(offset as string, 10) : 0,
      }
    );

    res.json({
      success: true,
      data: templates,
      count: templates.length,
    });
  } catch (error) {
    logger.error('❌ Failed to fetch templates', { error });
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch templates',
    });
  }
});

/**
 * POST /api/templates/workspace/:workspaceId
 * Create a new template
 */
router.post('/workspace/:workspaceId', async (req: AuthRequest, res: Response): Promise<void> => {
  const { workspaceId } = req.params;
  const userId = (req as any).userId || 'anonymous';

  try {
    const template = await templateMarketplaceService.createTemplate(
      workspaceId,
      userId,
      req.body as CreateTemplateInput
    );

    res.status(201).json({
      success: true,
      data: template,
    });
  } catch (error) {
    logger.error('❌ Failed to create template', { error });
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create template',
    });
  }
});

/**
 * GET /api/templates/workspace/:workspaceId/stats
 * Get template stats for a workspace
 */
router.get('/workspace/:workspaceId/stats', async (req: AuthRequest, res: Response): Promise<void> => {
  const { workspaceId } = req.params;

  try {
    const stats = await templateMarketplaceService.getWorkspaceStats(workspaceId);

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    logger.error('❌ Failed to fetch template stats', { error });
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch stats',
    });
  }
});

// =============================================================================
// SINGLE TEMPLATE OPERATIONS
// =============================================================================

/**
 * GET /api/templates/:templateId
 * Get template by ID
 */
router.get('/:templateId', async (req: AuthRequest, res: Response): Promise<void> => {
  const { templateId } = req.params;

  try {
    const template = await templateMarketplaceService.getById(templateId);

    if (!template) {
      res.status(404).json({
        success: false,
        error: 'Template not found',
      });
      return;
    }

    res.json({
      success: true,
      data: template,
    });
  } catch (error) {
    logger.error('❌ Failed to fetch template', { error });
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch template',
    });
  }
});

/**
 * PUT /api/templates/:templateId
 * Update a template
 */
router.put('/:templateId', async (req: AuthRequest, res: Response): Promise<void> => {
  const { templateId } = req.params;
  const userId = (req as any).userId || 'anonymous';
  const workspaceId = (req as any).workspaceId || '';

  try {
    const template = await templateMarketplaceService.updateTemplate(
      templateId,
      workspaceId,
      userId,
      req.body as UpdateTemplateInput
    );

    if (!template) {
      res.status(404).json({
        success: false,
        error: 'Template not found',
      });
      return;
    }

    res.json({
      success: true,
      data: template,
    });
  } catch (error) {
    logger.error('❌ Failed to update template', { error });
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update template',
    });
  }
});

/**
 * DELETE /api/templates/:templateId
 * Delete a template
 */
router.delete('/:templateId', async (req: AuthRequest, res: Response): Promise<void> => {
  const { templateId } = req.params;
  const userId = (req as any).userId || 'anonymous';
  const workspaceId = (req as any).workspaceId || '';

  try {
    const deleted = await templateMarketplaceService.deleteTemplate(
      templateId,
      workspaceId,
      userId
    );

    if (!deleted) {
      res.status(404).json({
        success: false,
        error: 'Template not found',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Template deleted',
    });
  } catch (error) {
    logger.error('❌ Failed to delete template', { error });
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete template',
    });
  }
});

// =============================================================================
// MARKETPLACE (PUBLIC)
// =============================================================================

/**
 * GET /api/templates/public
 * List public templates (marketplace)
 */
router.get('/public', async (req: AuthRequest, res: Response): Promise<void> => {
  const { category, query, tags, limit, offset } = req.query;

  try {
    const templates = await templateMarketplaceService.getPublicTemplates({
      category: category as TemplateCategory | undefined,
      query: query as string | undefined,
      tags: tags ? (tags as string).split(',') : undefined,
      limit: limit ? parseInt(limit as string, 10) : 50,
      offset: offset ? parseInt(offset as string, 10) : 0,
    });

    res.json({
      success: true,
      data: templates,
      count: templates.length,
    });
  } catch (error) {
    logger.error('❌ Failed to fetch public templates', { error });
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch public templates',
    });
  }
});

/**
 * GET /api/templates/featured
 * Get featured templates
 */
router.get('/featured', async (req: AuthRequest, res: Response): Promise<void> => {
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 10;

  try {
    const templates = await templateMarketplaceService.getFeaturedTemplates(limit);

    res.json({
      success: true,
      data: templates,
    });
  } catch (error) {
    logger.error('❌ Failed to fetch featured templates', { error });
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch featured templates',
    });
  }
});

/**
 * POST /api/templates/:templateId/clone
 * Clone a template to a workspace
 */
router.post('/:templateId/clone', async (req: AuthRequest, res: Response): Promise<void> => {
  const { templateId } = req.params;
  const { workspaceId } = req.body;
  const userId = (req as any).userId || 'anonymous';

  try {
    const cloned = await templateMarketplaceService.cloneTemplate(
      templateId,
      workspaceId,
      userId
    );

    if (!cloned) {
      res.status(404).json({
        success: false,
        error: 'Source template not found',
      });
      return;
    }

    res.status(201).json({
      success: true,
      data: cloned,
    });
  } catch (error) {
    logger.error('❌ Failed to clone template', { error });
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to clone template',
    });
  }
});

export default router;
