/**
 * 🚀 DEPLOY TO CLOUDFLARE TOOL
 * 
 * Deploys generated HTML/CSS sites to Cloudflare Pages.
 * Creates subdomain.emotix.app URLs for user projects.
 * 
 * Usage in workflow:
 * 1. First use create_landing_page to generate HTML
 * 2. Then use deploy_to_cloudflare to publish it
 */

import { logger } from '../config/logger';
import { deploymentService } from '../services/DeploymentService';
import { staticSiteGeneratorService } from '../services/StaticSiteGeneratorService';

interface DeployToCloudflareArgs {
  // Required
  subdomain: string;        // e.g., "airline-travel" -> airline-travel.emotix.app
  
  // Option 1: Provide HTML directly
  htmlContent?: string;     // Full HTML content
  
  // Option 2: Generate from description
  siteDescription?: string; // AI generates site from this
  headline?: string;
  
  // Additional files (optional)
  additionalFiles?: Array<{
    path: string;
    content: string;
  }>;
  
  // Site config
  siteTitle?: string;
  ctaText?: string;       // Call-to-action button text
  ctaLink?: string;       // Call-to-action button URL

  // Workflow context (injected by ToolExecutionService)
  _workflowContext?: {
    taskId?: string;
    projectId?: string;
    projectName?: string;
  };
}

interface DeploymentResult {
  type: 'deployment';
  success: boolean;
  url?: string;
  subdomain?: string;
  error?: string;
  files?: string[];
}

/**
 * 🎯 Main Entry Point - Deploy to Cloudflare
 */
export async function executeDeployToCloudflare(args: DeployToCloudflareArgs): Promise<DeploymentResult> {
  const startTime = Date.now();
  
  try {
    const ctx = args._workflowContext;
    const projectId = ctx?.projectId;
    
    if (!projectId) {
      return {
        type: 'deployment',
        success: false,
        error: 'No project context available. This tool must be used within a project workflow.',
      };
    }

    if (!args.subdomain) {
      // Generate subdomain from project name
      args.subdomain = ctx.projectName?.toLowerCase().replace(/[^a-z0-9]/g, '-') || 'site';
    }

    logger.info('🚀 Starting Cloudflare deployment', {
      projectId,
      subdomain: args.subdomain,
      hasHtml: !!args.htmlContent,
      hasDescription: !!args.siteDescription,
    });

    // Determine files to deploy
    let files: Array<{ path: string; content: string }> = [];

    if (args.htmlContent) {
      // Option 1: Direct HTML provided
      files = [
        { path: 'index.html', content: args.htmlContent },
        ...(args.additionalFiles || []),
      ];
    } else if (args.siteDescription) {
      // Option 2: Generate from description
      const projectName = args.siteTitle || ctx.projectName || 'Site';
      const generationResult = await staticSiteGeneratorService.generateLandingPage(
        projectName,
        args.headline || projectName,
        args.siteDescription,
        args.ctaText || 'Learn More',
        args.ctaLink || `https://${args.subdomain}.${process.env.CLOUDFLARE_PAGES_DOMAIN || 'emotix.app'}`
      );

      if (!generationResult.success || generationResult.files.length === 0) {
        return {
          type: 'deployment',
          success: false,
          error: 'Failed to generate site content',
        };
      }

      files = generationResult.files;
    } else {
      return {
        type: 'deployment',
        success: false,
        error: 'Either htmlContent or siteDescription is required',
      };
    }

    // Deploy to Cloudflare
    const result = await deploymentService.createDeployment(
      projectId,
      args.subdomain,
      files,
      {
        title: args.siteTitle,
        pages: files.filter(f => f.path.endsWith('.html')).length,
      }
    );

    if (!result.success) {
      return {
        type: 'deployment',
        success: false,
        error: result.error,
      };
    }

    const duration = Date.now() - startTime;
    logger.info('✅ Cloudflare deployment complete', {
      projectId,
      subdomain: args.subdomain,
      url: result.deploymentUrl,
      durationMs: duration,
    });

    return {
      type: 'deployment',
      success: true,
      url: result.deploymentUrl,
      subdomain: args.subdomain,
      files: files.map(f => f.path),
    };

  } catch (error) {
    logger.error('Failed to deploy to Cloudflare', {
      subdomain: args.subdomain,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    
    return {
      type: 'deployment',
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * 📋 Tool Schema for Agent Framework
 */
export const deployToCloudflareSchema = {
  name: 'deploy_to_cloudflare',
  description: `Deploys a website to Cloudflare Pages with a custom subdomain.

Creates a live URL at the configured domain.

Use this tool after generating HTML content (e.g., with create_landing_page tool).

Examples:
- Deploy landing page: { "subdomain": "myapp", "htmlContent": "<html>...</html>" }
- Generate and deploy: { "subdomain": "myapp", "siteDescription": "SaaS for project management" }`,

  parameters: {
    type: 'object',
    properties: {
      subdomain: {
        type: 'string',
        description: 'Subdomain for the deployed site',
      },
      htmlContent: {
        type: 'string',
        description: 'Complete HTML content to deploy (from create_landing_page or similar)',
      },
      siteDescription: {
        type: 'string',
        description: 'If no HTML provided, describe the site to generate and deploy',
      },
      headline: {
        type: 'string',
        description: 'Main headline for generated site',
      },
      siteTitle: {
        type: 'string',
        description: 'Title for the site (appears in browser tab)',
      },
      ctaText: {
        type: 'string',
        description: 'Call-to-action button text (e.g., "Get Started", "Sign Up")',
      },
      ctaLink: {
        type: 'string',
        description: 'Call-to-action button URL',
      },
    },
    required: ['subdomain'],
  },
};
