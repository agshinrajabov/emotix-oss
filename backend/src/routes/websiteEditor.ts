import { Router, Response } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { websiteEditorService } from '../services/WebsiteEditorService';
import { logger } from '../config/logger';
import { ErrorFormatter } from '../utils/errorHandling';

const router = Router();

/**
 * 🎨 WEBSITE EDITOR API ROUTES
 * 
 * Provides endpoints for visual website editing:
 * - GET source code
 * - Save changes
 * - Redeploy to Cloudflare
 * - Version history & rollback
 * - Theme variable updates
 */

/**
 * GET /api/website-editor/:deliverableId/source
 * Get editable HTML source for a website
 */
router.get('/:deliverableId/source', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { deliverableId } = req.params;

    logger.info('📖 Getting editable website source', { 
      deliverableId, 
      userId: req.userId 
    });

    const website = await websiteEditorService.getEditableSource(deliverableId);

    if (!website) {
      res.status(404).json({ error: 'Website not found or not editable' });
      return;
    }

    res.json({ data: website });
  } catch (error) {
    logger.error('Get website source error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/website-editor/:deliverableId/save
 * Save changes to website HTML
 */
router.post('/:deliverableId/save', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { deliverableId } = req.params;
    const { html, changeDescription } = req.body as { 
      html: string; 
      changeDescription?: string;
    };

    if (!html || typeof html !== 'string') {
      res.status(400).json({ error: 'HTML content is required' });
      return;
    }

    logger.info('💾 Saving website changes', { 
      deliverableId, 
      htmlLength: html.length,
      userId: req.userId 
    });

    const result = await websiteEditorService.saveChanges({
      artifactId: deliverableId,  // Route uses deliverableId but service expects artifactId
      newHtml: html,
      changeDescription,
      userId: req.userId,
    });

    res.json({ 
      data: result,
      message: `Changes saved as version ${result.version}`,
    });
  } catch (error) {
    logger.error('Save website changes error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/website-editor/:deliverableId/publish
 * Redeploy website to Cloudflare
 */
router.post('/:deliverableId/publish', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { deliverableId } = req.params;

    logger.info('🚀 Publishing website', { 
      deliverableId, 
      userId: req.userId 
    });

    const result = await websiteEditorService.redeploy(deliverableId);

    if (result.success) {
      res.json({ 
        data: result,
        message: 'Website published successfully!',
      });
    } else {
      res.status(500).json({ 
        error: 'Failed to publish website',
        details: result.error,
      });
    }
  } catch (error) {
    logger.error('Publish website error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/website-editor/:deliverableId/versions
 * Get version history
 */
router.get('/:deliverableId/versions', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { deliverableId } = req.params;

    const website = await websiteEditorService.getEditableSource(deliverableId);

    if (!website) {
      res.status(404).json({ error: 'Website not found' });
      return;
    }

    // Return versions without full HTML (to save bandwidth)
    const versionsPreview = website.versions.map(v => ({
      version: v.version,
      createdAt: v.createdAt,
      createdBy: v.createdBy,
      changeDescription: v.changeDescription,
      htmlLength: v.html?.length || 0,
    }));

    res.json({ 
      data: versionsPreview,
      count: versionsPreview.length,
    });
  } catch (error) {
    logger.error('Get versions error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/website-editor/:deliverableId/revert/:versionIndex
 * Revert to a specific version
 */
router.post('/:deliverableId/revert/:versionIndex', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { deliverableId, versionIndex } = req.params;
    const index = parseInt(versionIndex, 10);

    if (isNaN(index)) {
      res.status(400).json({ error: 'Invalid version index' });
      return;
    }

    logger.info('⏪ Reverting website', { 
      deliverableId, 
      versionIndex: index,
      userId: req.userId 
    });

    const result = await websiteEditorService.revertToVersion(deliverableId, index);

    res.json({ 
      data: result,
      message: `Reverted to version ${index + 1}`,
    });
  } catch (error) {
    logger.error('Revert version error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * PATCH /api/website-editor/:deliverableId/theme
 * Update theme variables (colors, fonts, etc.)
 */
router.patch('/:deliverableId/theme', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { deliverableId } = req.params;
    const { variables } = req.body as { 
      variables: Record<string, string>;
    };

    if (!variables || typeof variables !== 'object') {
      res.status(400).json({ error: 'Theme variables object is required' });
      return;
    }

    logger.info('🎨 Updating theme variables', { 
      deliverableId, 
      variableCount: Object.keys(variables).length,
      userId: req.userId 
    });

    const result = await websiteEditorService.updateThemeVariables(deliverableId, variables);

    res.json({ 
      data: { success: result.success },
      message: 'Theme updated successfully',
    });
  } catch (error) {
    logger.error('Update theme error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

export default router;
