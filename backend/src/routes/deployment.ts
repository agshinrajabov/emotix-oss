/**
 * Deployment Routes
 * 
 * API endpoints for static site deployments to Cloudflare Pages.
 */

import { Router, Request, Response } from 'express';
import { authMiddleware } from '../middleware/auth';
import { deploymentService } from '../services/DeploymentService';
import { logger } from '../config/logger';
import { validateUUID } from '../middleware/validateUUID';

const router = Router();

/**
 * POST /api/projects/:projectId/deploy
 * Create a new deployment for a project
 */
router.post(
  '/projects/:projectId/deploy',
  validateUUID('projectId'),
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params;
      const { subdomain, files, siteConfig } = req.body;

      if (!subdomain) {
        return res.status(400).json({ error: 'Subdomain is required' });
      }

      if (!files || !Array.isArray(files) || files.length === 0) {
        return res.status(400).json({ error: 'Files array is required' });
      }

      // Validate file format
      for (const file of files) {
        if (!file.path || !file.content) {
          return res.status(400).json({ 
            error: 'Each file must have path and content properties' 
          });
        }
      }

      const result = await deploymentService.createDeployment(
        projectId,
        subdomain,
        files,
        siteConfig
      );

      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      res.json({
        success: true,
        deployment: result.deployment,
        url: result.deploymentUrl,
      });

    } catch (error) {
      logger.error('Failed to create deployment', {
        projectId: req.params.projectId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      res.status(500).json({ error: 'Failed to create deployment' });
    }
  }
);

/**
 * PUT /api/projects/:projectId/deploy
 * Update an existing deployment with new files
 * 
 * Used for:
 * - Editing website content
 * - Updating pages
 * - Re-deploying with changes
 */
router.put(
  '/projects/:projectId/deploy',
  validateUUID('projectId'),
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params;
      const { files } = req.body;

      if (!files || !Array.isArray(files) || files.length === 0) {
        return res.status(400).json({ error: 'Files array is required' });
      }

      // Validate file format
      for (const file of files) {
        if (!file.path || !file.content) {
          return res.status(400).json({ 
            error: 'Each file must have path and content properties' 
          });
        }
      }

      const result = await deploymentService.updateDeployment(projectId, files);

      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      res.json({
        success: true,
        deployment: result.deployment,
        url: result.deploymentUrl,
        message: 'Website updated successfully',
      });

    } catch (error) {
      logger.error('Failed to update deployment', {
        projectId: req.params.projectId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      res.status(500).json({ error: 'Failed to update deployment' });
    }
  }
);

/**
 * GET /api/projects/:projectId/deployment/content
 * Get deployed content info for a project
 * 
 * Returns deployment info and URL. Files should be fetched from deliverable.
 */
router.get(
  '/projects/:projectId/deployment/content',
  validateUUID('projectId'),
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params;

      const result = await deploymentService.getDeployedContent(projectId);

      if (!result.deployment) {
        return res.status(404).json({ error: 'No active deployment found' });
      }

      res.json({
        success: true,
        deployment: result.deployment,
        url: result.url,
        version: (result.deployment.siteConfig as any)?.version || 1,
        lastUpdated: (result.deployment.siteConfig as any)?.lastUpdated,
      });

    } catch (error) {
      logger.error('Failed to get deployment content', {
        projectId: req.params.projectId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      res.status(500).json({ error: 'Failed to get deployment content' });
    }
  }
);

/**
 * PATCH /api/projects/:projectId/deployment/subdomain
 * Change the subdomain for an existing deployment
 */
router.patch(
  '/projects/:projectId/deployment/subdomain',
  validateUUID('projectId'),
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params;
      const { subdomain } = req.body;

      if (!subdomain || typeof subdomain !== 'string') {
        return res.status(400).json({ error: 'Subdomain is required' });
      }

      if (subdomain.length < 2 || subdomain.length > 50) {
        return res.status(400).json({ error: 'Subdomain must be between 2 and 50 characters' });
      }

      const result = await deploymentService.changeSubdomain(projectId, subdomain);

      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      res.json({
        success: true,
        deployment: result.deployment,
        deploymentUrl: result.deploymentUrl,
      });

    } catch (error) {
      logger.error('Failed to change subdomain', {
        projectId: req.params.projectId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      res.status(500).json({ error: 'Failed to change subdomain' });
    }
  }
);

/**
 * GET /api/deployments/check-subdomain/:subdomain
 * Check if a subdomain is available
 */
router.get(
  '/deployments/check-subdomain/:subdomain',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { subdomain } = req.params;
      const excludeProjectId = req.query.projectId as string | undefined;
      const sanitized = deploymentService.sanitizeSubdomain(subdomain);

      if (!sanitized) {
        return res.json({ available: false, sanitized: '', error: 'Invalid subdomain' });
      }

      const available = await deploymentService.isSubdomainAvailable(sanitized, excludeProjectId);

      res.json({ available, sanitized });

    } catch (error) {
      logger.error('Failed to check subdomain availability', {
        subdomain: req.params.subdomain,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      res.status(500).json({ error: 'Failed to check subdomain' });
    }
  }
);

/**
 * GET /api/projects/:projectId/deployment
 * Get current deployment for a project
 */
router.get(
  '/projects/:projectId/deployment',
  validateUUID('projectId'),
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params;

      const deployment = await deploymentService.getDeploymentByProject(projectId);

      if (!deployment) {
        return res.status(404).json({ error: 'No deployment found' });
      }

      res.json(deployment);

    } catch (error) {
      logger.error('Failed to get deployment', {
        projectId: req.params.projectId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      res.status(500).json({ error: 'Failed to get deployment' });
    }
  }
);

/**
 * GET /api/deployments/:deploymentId/status
 * Get deployment status
 */
router.get(
  '/deployments/:deploymentId/status',
  validateUUID('deploymentId'),
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { deploymentId } = req.params;

      const result = await deploymentService.getDeploymentStatus(deploymentId);

      res.json(result);

    } catch (error) {
      logger.error('Failed to get deployment status', {
        deploymentId: req.params.deploymentId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      res.status(500).json({ error: 'Failed to get deployment status' });
    }
  }
);

/**
 * DELETE /api/deployments/:deploymentId
 * Delete a deployment
 */
router.delete(
  '/deployments/:deploymentId',
  validateUUID('deploymentId'),
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { deploymentId } = req.params;

      const success = await deploymentService.deleteDeployment(deploymentId);

      if (!success) {
        return res.status(404).json({ error: 'Deployment not found' });
      }

      res.json({ success: true, message: 'Deployment deleted' });

    } catch (error) {
      logger.error('Failed to delete deployment', {
        deploymentId: req.params.deploymentId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      res.status(500).json({ error: 'Failed to delete deployment' });
    }
  }
);

export default router;
