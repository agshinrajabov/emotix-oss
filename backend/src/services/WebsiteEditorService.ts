import { AppDataSource } from '../config/database';
import { TaskDeliveryPackage } from '../models/TaskDeliveryPackage';
import { Project } from '../models/Project';
import { logger } from '../config/logger';
import { deploymentService } from './DeploymentService';

/**
 * 🎨 WEBSITE EDITOR SERVICE
 * 
 * Provides CRUD operations for editing deployed websites.
 * Works with DeliveryPackage artifacts (not Deliverable entity).
 * Frontend passes artifact.id from pkg.artifacts array.
 */

interface WebsiteVersion {
  version: number;
  html: string;
  createdAt: Date;
  createdBy?: string;
  changeDescription?: string;
}

interface EditableWebsite {
  artifactId: string;
  packageId: string;
  projectId: string;
  title: string;
  currentHtml: string;
  deploymentUrl?: string;
  deploymentStatus?: 'live' | 'draft' | 'failed';
  lastDeployedAt?: Date;
  versions: WebsiteVersion[];
  themeVariables?: Record<string, string>;
}

interface SaveChangesInput {
  artifactId: string;
  newHtml: string;
  changeDescription?: string;
  userId?: string;
}

interface RedeployResult {
  success: boolean;
  url?: string;
  subdomain?: string;
  error?: string;
}

export class WebsiteEditorService {
  private packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
  private projectRepo = AppDataSource.getRepository(Project);

  /**
   * 🔍 Find package and artifact by artifact ID
   */
  private async findArtifactInPackages(artifactId: string): Promise<{
    package: TaskDeliveryPackage;
    artifact: any;
    artifactIndex: number;
  } | null> {
    const packages = await this.packageRepo
      .createQueryBuilder('pkg')
      .leftJoinAndSelect('pkg.task', 'task')
      .leftJoinAndSelect('task.project', 'project')
      .getMany();

    for (const pkg of packages) {
      const artifacts = (pkg as any).artifacts || [];
      const index = artifacts.findIndex((a: any) => a.id === artifactId);
      if (index !== -1) {
        return { package: pkg, artifact: artifacts[index], artifactIndex: index };
      }
    }
    return null;
  }

  /**
   * 🔍 Get editable website source
   */
  async getEditableSource(artifactId: string): Promise<EditableWebsite | null> {
    try {
      const result = await this.findArtifactInPackages(artifactId);
      if (!result) {
        logger.warn('❌ Artifact not found for editing', { artifactId });
        return null;
      }

      const { package: pkg, artifact } = result;

      if (artifact.type !== 'landing_page' && artifact.type !== 'website') {
        logger.warn('❌ Artifact is not a website', { artifactId, type: artifact.type });
        return null;
      }

      const content = artifact.content || {};
      let currentHtml = content?.formats?.html || content?.data?.html || content?.html || '';
      if (typeof content === 'string') currentHtml = content;

      const themeVariables = this.extractThemeVariables(currentHtml);
      const versions: WebsiteVersion[] = (content?.metadata?.versions || []).map((v: any, idx: number) => ({
        version: idx + 1,
        html: v.html,
        createdAt: new Date(v.createdAt),
        createdBy: v.createdBy,
        changeDescription: v.changeDescription,
      }));

      if (versions.length === 0 && currentHtml) {
        versions.push({ version: 1, html: currentHtml, createdAt: pkg.createdAt, changeDescription: 'Initial version' });
      }

      const project = (pkg.task as any)?.project;

      logger.info('📖 Loaded editable website source', { artifactId, packageId: pkg.id, htmlLength: currentHtml.length });

      return {
        artifactId,
        packageId: pkg.id,
        projectId: project?.id || '',
        title: artifact.title || 'Website',
        currentHtml,
        deploymentUrl: content?.metadata?.deploymentUrl || pkg.deploymentUrl || project?.websiteUrl,
        deploymentStatus: content?.metadata?.deploymentStatus || 'live',
        lastDeployedAt: content?.metadata?.lastDeployedAt ? new Date(content.metadata.lastDeployedAt) : undefined,
        versions,
        themeVariables,
      };
    } catch (error) {
      logger.error('❌ Failed to get editable source', { artifactId, error });
      throw error;
    }
  }

  /**
   * 💾 Save changes to website
   */
  async saveChanges(input: SaveChangesInput): Promise<{ success: boolean; version: number }> {
    try {
      const { artifactId, newHtml, changeDescription, userId } = input;
      const result = await this.findArtifactInPackages(artifactId);

      if (!result) throw new Error(`Artifact not found: ${artifactId}`);

      const { package: pkg, artifact, artifactIndex } = result;
      const content = artifact.content || {};
      const metadata = content.metadata || {};
      const versions = metadata.versions || [];

      const previousHtml = content?.formats?.html || content?.data?.html || content?.html;
      if (previousHtml) {
        versions.push({
          html: previousHtml,
          createdAt: new Date().toISOString(),
          createdBy: userId,
          changeDescription: changeDescription || 'Manual edit',
        });
      }

      const trimmedVersions = versions.slice(-10);

      const updatedContent = {
        ...content,
        formats: { ...content.formats, html: newHtml },
        data: { ...content.data, html: newHtml },
        html: newHtml,
        metadata: {
          ...metadata,
          versions: trimmedVersions,
          lastEditedAt: new Date().toISOString(),
          lastEditedBy: userId,
          deploymentStatus: 'draft',
        },
      };

      const artifacts = [...((pkg as any).artifacts || [])];
      artifacts[artifactIndex] = { ...artifact, content: updatedContent };
      (pkg as any).artifacts = artifacts;
      pkg.updatedAt = new Date();

      await this.packageRepo.save(pkg);

      logger.info('💾 Website changes saved', { artifactId, packageId: pkg.id, newVersion: trimmedVersions.length + 1 });

      return { success: true, version: trimmedVersions.length + 1 };
    } catch (error) {
      logger.error('❌ Failed to save website changes', { error });
      throw error;
    }
  }

  /**
   * 🚀 Redeploy website to Cloudflare
   */
  async redeploy(artifactId: string): Promise<RedeployResult> {
    try {
      const result = await this.findArtifactInPackages(artifactId);
      if (!result) throw new Error(`Artifact not found: ${artifactId}`);

      const { package: pkg, artifact, artifactIndex } = result;
      const content = artifact.content || {};
      const html = content?.formats?.html || content?.data?.html || content?.html;

      if (!html) throw new Error('No HTML content found in artifact');

      const project = (pkg.task as any)?.project;
      const projectId = project?.id;
      
      if (!projectId) {
        throw new Error('No project associated with this artifact');
      }

      logger.info('🚀 Redeploying website', { artifactId, projectId, htmlLength: html.length });

      // Use deploymentService.updateDeployment which takes projectId directly
      const files = [{ path: 'index.html', content: html }];
      const deployResult = await deploymentService.updateDeployment(projectId, files);

      if (deployResult.success && deployResult.deploymentUrl) {
        const url = deployResult.deploymentUrl;
        const subdomain = url.replace('https://', '').split('.')[0];

        const updatedContent = {
          ...content,
          metadata: {
            ...content.metadata,
            deploymentUrl: url,
            deploymentSubdomain: subdomain,
            deploymentStatus: 'live',
            lastDeployedAt: new Date().toISOString(),
          },
        };

        const artifacts = [...((pkg as any).artifacts || [])];
        artifacts[artifactIndex] = { ...artifact, content: updatedContent };
        (pkg as any).artifacts = artifacts;
        pkg.deploymentUrl = url;
        pkg.deploymentSubdomain = subdomain;
        pkg.deploymentStatus = 'live';
        await this.packageRepo.save(pkg);

        if (project) {
          project.websiteUrl = url;
          await this.projectRepo.save(project);
        }

        logger.info('✅ Website redeployed successfully', { artifactId, url });
        return { success: true, url, subdomain };
      } else {
        logger.error('❌ Deployment failed', { error: deployResult.error });
        return { success: false, error: deployResult.error || 'Deployment failed' };
      }
    } catch (error) {
      logger.error('❌ Failed to redeploy website', { artifactId, error });
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * ⏪ Revert to a previous version
   */
  async revertToVersion(artifactId: string, versionIndex: number): Promise<{ success: boolean }> {
    try {
      const result = await this.findArtifactInPackages(artifactId);
      if (!result) throw new Error(`Artifact not found: ${artifactId}`);

      const { artifact } = result;
      const content = artifact.content || {};
      const versions = content?.metadata?.versions || [];

      if (versionIndex < 0 || versionIndex >= versions.length) {
        throw new Error(`Invalid version index: ${versionIndex}`);
      }

      const targetVersion = versions[versionIndex];
      await this.saveChanges({
        artifactId,
        newHtml: targetVersion.html,
        changeDescription: `Reverted to version ${versionIndex + 1}`,
      });

      logger.info('⏪ Reverted to version', { artifactId, versionIndex });
      return { success: true };
    } catch (error) {
      logger.error('❌ Failed to revert version', { artifactId, versionIndex, error });
      throw error;
    }
  }

  /**
   * 🎨 Update theme variables
   */
  async updateThemeVariables(
    artifactId: string,
    variables: Record<string, string>
  ): Promise<{ success: boolean; newHtml: string }> {
    try {
      const website = await this.getEditableSource(artifactId);
      if (!website) throw new Error('Website not found');

      let html = website.currentHtml;
      Object.entries(variables).forEach(([varName, value]) => {
        const regex = new RegExp(`(--${varName}\\s*:\\s*)([^;]+)(;)`, 'g');
        html = html.replace(regex, `$1${value}$3`);
      });

      await this.saveChanges({
        artifactId,
        newHtml: html,
        changeDescription: `Theme update: ${Object.keys(variables).join(', ')}`,
      });

      return { success: true, newHtml: html };
    } catch (error) {
      logger.error('❌ Failed to update theme variables', { artifactId, error });
      throw error;
    }
  }

  /**
   * 🔧 Extract CSS variables from HTML
   */
  private extractThemeVariables(html: string): Record<string, string> {
    const variables: Record<string, string> = {};
    const rootMatch = html.match(/:root\s*\{([^}]+)\}/);
    if (rootMatch) {
      const declarations = rootMatch[1];
      const varRegex = /--([a-zA-Z-]+)\s*:\s*([^;]+);/g;
      let match;
      while ((match = varRegex.exec(declarations)) !== null) {
        variables[match[1]] = match[2].trim();
      }
    }
    return variables;
  }
}

export const websiteEditorService = new WebsiteEditorService();
