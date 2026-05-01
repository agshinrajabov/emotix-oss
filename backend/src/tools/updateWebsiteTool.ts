import { logger } from '../config/logger';
import { deploymentService, DeploymentFile } from '../services/DeploymentService';
import { AppDataSource } from '../config/database';
import { Deliverable } from '../models/Deliverable';
import { Task } from '../models/Task';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';

/**
 * 🔄 UPDATE WEBSITE TOOL
 * 
 * Updates an existing deployed website with new or modified pages.
 * Used by AI agents to make changes to deployed sites.
 * 
 * Features:
 * - Update specific pages
 * - Add new pages to existing site
 * - Preserve existing pages (optional)
 * - Version tracking
 */

export interface UpdateWebsiteArgs {
  // Target project (from workflow context)
  projectId?: string;
  
  // Files to update/add
  files: Array<{
    path: string;      // e.g., "index.html", "about.html", "css/styles.css"
    content: string;   // New content for the file
  }>;
  
  // Options
  preserveOtherPages?: boolean;  // Keep pages not in files array (future)
  reason?: string;               // Why the update is being made
  
  // Workflow Context (injected)
  _workflowContext?: {
    taskId?: string;
    projectId?: string;
    projectName?: string;
    workspaceId?: string;
  };
}

export interface UpdateWebsiteResult {
  type: 'website_update';
  success: boolean;
  url?: string;
  version?: number;
  updatedFiles: string[];
  error?: string;
}

/**
 * 🎯 Execute Update Website Tool
 */
export async function executeUpdateWebsite(
  args: UpdateWebsiteArgs
): Promise<UpdateWebsiteResult> {
  const projectId = args.projectId || args._workflowContext?.projectId;
  
  logger.info('🔄 [UpdateWebsite] Starting website update', {
    projectId,
    fileCount: args.files?.length || 0,
    reason: args.reason,
  });

  if (!projectId) {
    logger.error('❌ [UpdateWebsite] No project ID provided');
    return {
      type: 'website_update',
      success: false,
      updatedFiles: [],
      error: 'Project ID is required for website updates',
    };
  }

  if (!args.files || args.files.length === 0) {
    logger.error('❌ [UpdateWebsite] No files provided');
    return {
      type: 'website_update',
      success: false,
      updatedFiles: [],
      error: 'At least one file is required for website update',
    };
  }

  try {
    // Convert to DeploymentFile format
    const deploymentFiles: DeploymentFile[] = args.files.map(f => ({
      path: f.path,
      content: f.content,
    }));

    // Update deployment
    const result = await deploymentService.updateDeployment(projectId, deploymentFiles);

    if (!result.success) {
      return {
        type: 'website_update',
        success: false,
        updatedFiles: args.files.map(f => f.path),
        error: result.error || 'Deployment update failed',
      };
    }

    // Get version from deployment
    const version = (result.deployment?.siteConfig as any)?.version || 1;

    logger.info('✅ [UpdateWebsite] Website updated successfully', {
      projectId,
      url: result.deploymentUrl,
      version,
      filesUpdated: args.files.map(f => f.path),
    });

    return {
      type: 'website_update',
      success: true,
      url: result.deploymentUrl,
      version,
      updatedFiles: args.files.map(f => f.path),
    };

  } catch (error: any) {
    logger.error('❌ [UpdateWebsite] Failed to update website', {
      projectId,
      error: error.message,
    });

    return {
      type: 'website_update',
      success: false,
      updatedFiles: [],
      error: error.message || 'Unknown error during website update',
    };
  }
}

/**
 * 📝 Helper: Generate updated page content with AI
 *
 * Used when only partial updates are needed (e.g., "change the headline")
 */
export async function generatePageUpdate(
  currentContent: string,
  updateInstructions: string,
  projectContext?: {
    businessName?: string;
    brandColor?: string;
  },
  workflowContext?: {
    workspaceId?: string;
    taskId?: string;
  }
): Promise<string> {
  logger.info('📝 [UpdateWebsite] Generating page update with AI', {
    contentLength: currentContent.length,
    instructions: updateInstructions,
    hasProjectContext: !!projectContext,
  });

  try {
    const contextInfo = projectContext
      ? `\nBusiness Name: ${projectContext.businessName || 'N/A'}\nBrand Color: ${projectContext.brandColor || 'N/A'}`
      : '';

    const response = await UnifiedAIService.complete({
      taskTitle: 'Update website page',
      taskDescription: `Apply changes: ${updateInstructions.substring(0, 100)}`,
      workspaceId: workflowContext?.workspaceId,
      taskId: workflowContext?.taskId,
      systemPrompt: `You are an expert web developer. You will receive HTML content and update instructions.

YOUR TASK: Apply the requested changes to the HTML while preserving:
- The overall structure and layout
- Existing CSS styles and classes
- All JavaScript functionality
- Responsive design properties
- Meta tags and head content

RULES:
1. Only modify what's explicitly requested
2. Keep the same coding style and conventions
3. Return the COMPLETE updated HTML (not just the changed parts)
4. Do NOT add comments about what you changed
5. Preserve all existing content that wasn't asked to change${contextInfo}`,
      userPrompt: `UPDATE INSTRUCTIONS:\n${updateInstructions}\n\nCURRENT HTML:\n${currentContent}`,
      priority: 'quality',
      temperature: 0.3,
      maxTokens: 8000,
    });

    const updatedContent = response.content?.trim();

    if (!updatedContent || updatedContent.length < 50) {
      logger.warn('⚠️ [UpdateWebsite] AI returned too little content, keeping original');
      return currentContent;
    }

    // Basic validation: ensure it still looks like HTML
    if (!updatedContent.includes('<') || !updatedContent.includes('>')) {
      logger.warn('⚠️ [UpdateWebsite] AI response does not look like HTML, keeping original');
      return currentContent;
    }

    logger.info('✅ [UpdateWebsite] AI page update generated', {
      originalLength: currentContent.length,
      updatedLength: updatedContent.length,
    });

    return updatedContent;
  } catch (error) {
    logger.error('❌ [UpdateWebsite] AI page update failed, returning original', {
      error: error instanceof Error ? error.message : 'Unknown',
    });
    return currentContent;
  }
}
