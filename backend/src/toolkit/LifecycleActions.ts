import { logger } from '../config/logger';
import { Deliverable } from '../models/Deliverable';
import { deploymentService } from '../services/DeploymentService';
import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';

/** Deliverable types that can be deployed as static sites */
const DEPLOYABLE_TYPES = ['landing_page', 'multi_page_website', 'ui_design'];

/** Keywords that indicate a project is website-oriented (ui_design should wait for actual HTML) */
const WEBSITE_PROJECT_KEYWORDS = [
  'website', 'landing page', 'web app', 'web site', 'homepage',
  'site', 'portal', 'web platform',
];

/**
 * 🛠️ Lifecycle Action Interface
 */
export interface LifecycleAction {
  name: string;
  execute(deliverable: Deliverable): Promise<void>;
}

/**
 * 🚀 Auto-Deploy Action
 * Automatically deploys landing pages and multi-page websites to Cloudflare
 */
export class AutoDeployAction implements LifecycleAction {
  name = 'AutoDeploy';

  async execute(deliverable: Deliverable): Promise<void> {
    const { type, content, task } = deliverable;

    logger.info('[AutoDeploy] Checking deliverable for deployment', {
      type,
      hasContent: !!content,
      hasFormatsHtml: !!(content as any)?.formats?.html,
      hasDataHtml: !!(content as any)?.data?.html,
      hasFiles: Array.isArray((content as any)?.data?.files),
      fileCount: (content as any)?.data?.files?.length || 0,
      projectId: task?.project?.id,
    });

    if (!DEPLOYABLE_TYPES.includes(type)) {
      logger.info('[AutoDeploy] Skipping: Not a deployable type', { type });
      return;
    }

    // For website projects, skip ui_design — wait for the actual landing_page HTML deliverable
    if (type === 'ui_design' && task?.project) {
        const text = `${task.project.name || ''} ${task.project.description || ''}`.toLowerCase();
        const isWebsiteProject = WEBSITE_PROJECT_KEYWORDS.some(kw => text.includes(kw));

        if (isWebsiteProject) {
            logger.info('[AutoDeploy] Skipping ui_design for website project', {
                projectId: task.project.id,
            });
            return;
        }
    }

    // Attempt to get project ID from relations
    const projectId = task?.project?.id;
    
    if (!projectId) {
      logger.warn('⚠️ Cannot auto-deploy: No project context found on task', { 
        deliverableId: deliverable.id,
        taskId: task?.id 
      });
      return;
    }

    try {
      // Get project details for subdomain
      const projectRepo = AppDataSource.getRepository(Project);
      const project = await projectRepo.findOne({ where: { id: projectId } });
      const subdomain = project?.name || null;

      let files: Array<{ path: string; content: string }> = [];

      // 🌐 Handle multi-page website (multiple files)
      if (type === 'multi_page_website') {
        const websiteData = (content as any)?.data;
        
        if (websiteData?.files && Array.isArray(websiteData.files)) {
          files = websiteData.files;
          logger.info('🌐 [AutoDeploy] Multi-page website detected', {
            fileCount: files.length,
            pages: files.filter(f => f.path.endsWith('.html')).map(f => f.path),
          });
        } else {
          logger.warn('⚠️ [AutoDeploy] Multi-page website has no files array');
          return;
        }
      }
      // 📄 Handle single-page (landing_page, ui_design)
      else {
        const htmlContent = (content as any)?.formats?.html || (content as any)?.data?.html;
        
        if (!htmlContent) {
          logger.info('⏭️ [AutoDeploy] Skipping: No HTML content found', { type });
          return;
        }
        
        files = [{ path: 'index.html', content: htmlContent }];
        logger.info('📄 [AutoDeploy] Single-page content detected', {
          contentLength: htmlContent.length,
        });
      }

      if (files.length === 0) {
        logger.warn('⚠️ [AutoDeploy] No files to deploy');
        return;
      }

      const deploymentTitle = type === 'multi_page_website' 
        ? `Multi-Page Website: ${project?.name || 'Website'}`
        : `Landing Page: ${project?.name || 'Page'}`;

      logger.info('🚀 Triggering Auto-Deploy', { 
        deliverableId: deliverable.id,
        projectId,
        type,
        fileCount: files.length,
      });

      const result = await deploymentService.createDeployment(
        projectId,
        subdomain,
        files,
        {
          title: `Auto-deploy: ${deploymentTitle}`,
          description: `Automatically deployed via Workflow Lifecycle from deliverable ${deliverable.id}`
        }
      );

      if (result.success && result.deploymentUrl) {
        // 1. Update Project with Live URL
        if (project) {
          project.websiteUrl = result.deploymentUrl;
          await projectRepo.save(project);
          logger.info('🔗 Linked deployment URL to Project', { projectId, url: result.deploymentUrl });
        }

        // 2. Update Deliverable with deployment info (in content.metadata)
        const deliverableRepo = AppDataSource.getRepository(Deliverable);
        
        if (!deliverable.content) {
          deliverable.content = { data: {}, formats: {}, metadata: {} };
        }
        if (!deliverable.content.metadata) {
          deliverable.content.metadata = {};
        }

        deliverable.content.metadata.deploymentUrl = result.deploymentUrl;
        deliverable.content.metadata.deploymentStatus = 'live';
        (deliverable.content.metadata as any).deployedAt = new Date().toISOString();
        (deliverable.content.metadata as any).fileCount = files.length;

        await deliverableRepo.save(deliverable);

        logger.info('✅ Auto-Deploy successful', { 
          url: result.deploymentUrl,
          projectId,
          type,
          fileCount: files.length,
        });
      } else {
        // Track failure in deliverable metadata so UI can show status
        const deliverableRepo = AppDataSource.getRepository(Deliverable);
        if (!deliverable.content) {
          deliverable.content = { data: {}, formats: {}, metadata: {} };
        }
        if (!deliverable.content.metadata) {
          deliverable.content.metadata = {};
        }
        deliverable.content.metadata.deploymentStatus = 'failed';
        (deliverable.content.metadata as any).deploymentError = result.error;
        (deliverable.content.metadata as any).deploymentAttemptAt = new Date().toISOString();
        await deliverableRepo.save(deliverable);

        logger.error('❌ Auto-Deploy failed', {
          error: result.error,
          projectId,
          type,
        });
      }
    } catch (error: any) {
      logger.error('💥 Auto-Deploy crashed', { 
        error: error.message,
        projectId,
        type,
      });
    }
  }
}
