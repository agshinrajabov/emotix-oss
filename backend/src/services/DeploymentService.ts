/**
 * DeploymentService
 * 
 * Manages static site deployments to Cloudflare Pages using Wrangler CLI.
 * Features:
 * - Auto-generates unique subdomains from project/workflow names
 * - Deploys via Wrangler CLI (more reliable than Direct Upload API)
 * - Automatically adds custom domain (subdomain.emotix.app)
 * - Tracks deployment status in database
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { AppDataSource } from '../config/database';
import { logger } from '../config/logger';
import { ProjectDeployment, DeploymentStatus } from '../models/ProjectDeployment';
import { Project } from '../models/Project';
import { Deliverable } from '../models/Deliverable';
import { AnalyticsTrackingScript } from './AnalyticsTrackingScript';

const execAsync = promisify(exec);

export interface DeploymentFile {
  path: string;       // e.g., "index.html", "css/styles.css"
  content: string;    // File content
}

interface CreateDeploymentResult {
  success: boolean;
  deployment?: ProjectDeployment;
  deploymentUrl?: string;
  pagesDevUrl?: string;
  error?: string;
}

interface DeploymentStatusResult {
  status: DeploymentStatus;
  url?: string;
  error?: string;
}

export class DeploymentService {
  private deploymentRepo = AppDataSource.getRepository(ProjectDeployment);
  private projectRepo = AppDataSource.getRepository(Project);
  
  // ✅ FIX: Read env vars at runtime via getters, not at class initialization
  private get CF_ACCOUNT_ID(): string {
    return process.env.CLOUDFLARE_ACCOUNT_ID || '';
  }
  
  private get CF_API_TOKEN(): string {
    return process.env.CLOUDFLARE_API_TOKEN || '';
  }
  
  private get CF_PAGES_DOMAIN(): string {
    return process.env.CLOUDFLARE_PAGES_DOMAIN || 'emotix.app';
  }

  private get CF_PROJECT_PREFIX(): string {
    return process.env.CLOUDFLARE_PROJECT_PREFIX || 'emotix';
  }

  private readonly CF_API_BASE = 'https://api.cloudflare.com/client/v4';

  /**
   * Create a new deployment for a project
   * Auto-generates unique subdomain if not provided
   */
  async createDeployment(
    projectId: string,
    subdomain: string | null,
    files: DeploymentFile[],
    siteConfig?: ProjectDeployment['siteConfig']
  ): Promise<CreateDeploymentResult> {
    const startTime = Date.now();
    
    try {
      // Get project for name
      const project = await this.projectRepo.findOne({
        where: { id: projectId },
      });
      
      if (!project) {
        return { success: false, error: 'Project not found' };
      }

      // Auto-generate subdomain if not provided
      let finalSubdomain = subdomain
        ? this.sanitizeSubdomain(subdomain)
        : await this.generateUniqueSubdomain(project.name);
        
      if (!finalSubdomain) {
        return { success: false, error: 'Could not generate valid subdomain' };
      }

      // Check if subdomain is already taken by another project
      let existing = await this.deploymentRepo.findOne({
        where: { subdomain: finalSubdomain },
      });

      // Auto-recover: if taken by another project, generate a unique variant
      if (existing && existing.projectId !== projectId) {
        logger.info('🔄 Subdomain taken by another project, generating unique variant', {
          requested: finalSubdomain,
          ownedByProject: existing.projectId,
          requestingProject: projectId,
        });
        const uniqueSubdomain = await this.generateUniqueSubdomain(project.name);
        // Re-check with the new subdomain (should be unique, but be safe)
        existing = await this.deploymentRepo.findOne({
          where: { subdomain: uniqueSubdomain },
        });
        if (existing && existing.projectId !== projectId) {
          return { success: false, error: `Could not find available subdomain for "${project.name}"` };
        }
        // Use the unique subdomain from here on
        finalSubdomain = uniqueSubdomain;
      }

      const deploymentUrl = `https://${finalSubdomain}.${this.CF_PAGES_DOMAIN}`;

      // Create or update deployment record
      let deployment = existing || this.deploymentRepo.create({
        projectId,
        subdomain: finalSubdomain,
        deploymentUrl,
        status: 'pending',
        siteConfig,
      });

      deployment.status = 'building';
      deployment.errorMessage = null;
      deployment.buildLogs = [
        { timestamp: new Date().toISOString(), message: 'Starting deployment...' }
      ];

      await this.deploymentRepo.save(deployment);

      // Enable analytics and inject tracking script into HTML files
      deployment.analyticsEnabled = true;
      deployment.trackingScriptVersion = '1.0.0';
      await this.deploymentRepo.save(deployment);

      const analyticsEndpoint = process.env.BACKEND_URL || 'https://api.emotix.app';
      const injectedFiles = files.map(file => {
        if (file.path.endsWith('.html')) {
          return {
            ...file,
            content: AnalyticsTrackingScript.injectIntoHtml(
              file.content,
              deployment.id,
              analyticsEndpoint,
              deployment.trackingScriptVersion!,
            ),
          };
        }
        return file;
      });

      logger.info('🚀 Starting Cloudflare deployment', {
        projectId,
        subdomain: finalSubdomain,
        fileCount: injectedFiles.length,
        analyticsEnabled: true,
      });

      // Create temp directory and write files
      const tempDir = await this.createTempDeploymentDir(finalSubdomain, injectedFiles);

      try {
        // Deploy using Wrangler CLI
        const cfProjectName = `${this.CF_PROJECT_PREFIX}-${finalSubdomain}`;
        const wranglerResult = await this.deployWithWrangler(cfProjectName, tempDir);

        if (!wranglerResult.success) {
          // ⚠️ DEV MODE: If valid credential issue, mocking success for demo/dev purposes
          if (!this.CF_API_TOKEN && process.env.NODE_ENV !== 'production') {
             logger.warn('⚠️ MOCK DEPLOYMENT TRIGGERED', {
               reason: 'Missing Cloudflare credentials',
               hasToken: !!this.CF_API_TOKEN,
               tokenLength: this.CF_API_TOKEN?.length,
               env: process.env.NODE_ENV
             });

             
             // Mock success
             const mockUrl = `https://${finalSubdomain}.${this.CF_PAGES_DOMAIN}`; // Use configured domain

             
             // Update deployment record
             deployment.status = 'live';
             deployment.deploymentUrl = mockUrl;
             deployment.cloudflareProjectId = `mock-${finalSubdomain}`;
             deployment.lastDeployedAt = new Date();
             deployment.buildLogs = [
              ...(deployment.buildLogs || []),
              { timestamp: new Date().toISOString(), message: '⚠️ Mock Deployment (Dev Mode)' },
              { timestamp: new Date().toISOString(), message: `Simulated Live at: ${mockUrl}` }
             ];
    
             await this.deploymentRepo.save(deployment);
             
             return {
               success: true,
               deployment,
               deploymentUrl: mockUrl,
               pagesDevUrl: mockUrl
             };
          }

          deployment.status = 'failed';
          deployment.errorMessage = wranglerResult.error || 'Deployment failed';
          await this.deploymentRepo.save(deployment);
          return { success: false, error: wranglerResult.error };
        }

        // Add custom domain
        await this.addCustomDomain(cfProjectName, `${finalSubdomain}.${this.CF_PAGES_DOMAIN}`);

        // Update deployment record
        deployment.status = 'live';
        deployment.cloudflareProjectId = cfProjectName;
        deployment.cloudflareDeploymentId = wranglerResult.deploymentId;
        deployment.lastDeployedAt = new Date();
        deployment.buildLogs = [
          ...(deployment.buildLogs || []),
          { timestamp: new Date().toISOString(), message: 'Deployment successful!' },
          { timestamp: new Date().toISOString(), message: `Live at: ${deploymentUrl}` }
        ];

        await this.deploymentRepo.save(deployment);

        const duration = Date.now() - startTime;
        logger.info('✅ Cloudflare deployment successful', {
          projectId,
          subdomain: finalSubdomain,
          deploymentUrl,
          pagesDevUrl: wranglerResult.pagesDevUrl,
          durationMs: duration,
        });

        return {
          success: true,
          deployment,
          deploymentUrl,
          pagesDevUrl: wranglerResult.pagesDevUrl,
        };

      } finally {
        // Cleanup temp directory
        await this.cleanupTempDir(tempDir);
      }

    } catch (error) {
      logger.error('Failed to create deployment', {
        projectId,
        subdomain,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Generate a unique subdomain from project name
   */
  async generateUniqueSubdomain(projectName: string): Promise<string> {
    const base = this.sanitizeSubdomain(projectName);
    
    // Check if base is available
    const existing = await this.deploymentRepo.findOne({
      where: { subdomain: base },
    });
    
    if (!existing) {
      return base;
    }

    // Add random suffix
    for (let i = 0; i < 10; i++) {
      const suffix = this.generateRandomSuffix(4);
      const candidate = `${base}-${suffix}`;
      
      const exists = await this.deploymentRepo.findOne({
        where: { subdomain: candidate },
      });
      
      if (!exists) {
        return candidate;
      }
    }

    // Fallback: timestamp-based
    return `${base}-${Date.now().toString(36)}`;
  }

  /**
   * Generate random alphanumeric suffix
   */
  private generateRandomSuffix(length: number): string {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  /**
   * Sanitize subdomain to valid format
   */
  sanitizeSubdomain(input: string): string {
    return input
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/--+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50); // Keep short for readability
  }

  /**
   * Create temporary directory with deployment files
   */
  private async createTempDeploymentDir(subdomain: string, files: DeploymentFile[]): Promise<string> {
    const tempDir = path.join(os.tmpdir(), `${this.CF_PROJECT_PREFIX}-deploy-${subdomain}-${Date.now()}`);
    await fs.promises.mkdir(tempDir, { recursive: true });

    for (const file of files) {
      const filePath = path.join(tempDir, file.path);
      const fileDir = path.dirname(filePath);
      
      await fs.promises.mkdir(fileDir, { recursive: true });
      await fs.promises.writeFile(filePath, file.content, 'utf-8');
    }

    return tempDir;
  }

  /**
   * Cleanup temporary directory
   */
  private async cleanupTempDir(tempDir: string): Promise<void> {
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true });
    } catch (error) {
      logger.warn('Failed to cleanup temp dir', { tempDir, error });
    }
  }

  /**
   * Deploy using Wrangler CLI
   */
  private async deployWithWrangler(
    projectName: string,
    sourceDir: string
  ): Promise<{ success: boolean; deploymentId?: string; pagesDevUrl?: string; error?: string }> {
    try {
      const envPrefix = `CLOUDFLARE_API_TOKEN="${this.CF_API_TOKEN}" CLOUDFLARE_ACCOUNT_ID="${this.CF_ACCOUNT_ID}"`;

      // Step 0: Clear stale npx cache to prevent ENOTEMPTY errors
      // (wrangler is installed via npx and npm cache corruption causes rename failures)
      try {
        await execAsync('rm -rf ~/.npm/_npx/*/node_modules/.miniflare-* 2>/dev/null || true', { timeout: 5000 });
      } catch { /* best-effort cleanup */ }

      // Step 1: Ensure project exists (create if not)
      await this.ensurePagesProjectExists(projectName, envPrefix);

      // Step 2: Deploy to the project
      const command = `${envPrefix} npx wrangler pages deploy "${sourceDir}" --project-name="${projectName}" --branch=main --commit-dirty=true`;
      
      const logSafeCommand = command.replace(this.CF_API_TOKEN, '***').replace(this.CF_ACCOUNT_ID, '***');
      logger.info('Executing Wrangler deploy', { command: logSafeCommand });

      const { stdout, stderr } = await execAsync(command, { 
        timeout: 120000, // 2 minute timeout
        maxBuffer: 10 * 1024 * 1024, // 10MB buffer
      });

      const output = stdout + stderr;
      
      // Extract deployment URL from output
      // Format: "Deployment complete! Take a peek over at https://xxx.project.pages.dev"
      const urlMatch = output.match(/https:\/\/[a-z0-9]+\.[a-z0-9-]+\.pages\.dev/i);
      const pagesDevUrl = urlMatch ? urlMatch[0] : undefined;
      
      // Extract deployment ID from URL (the hash before project name)
      const idMatch = pagesDevUrl?.match(/https:\/\/([a-z0-9]+)\./i);
      const deploymentId = idMatch ? idMatch[1] : undefined;

      logger.info('Wrangler deploy complete', { 
        pagesDevUrl, 
        deploymentId,
        outputPreview: output.slice(-500) 
      });

      return {
        success: true,
        deploymentId,
        pagesDevUrl,
      };

    } catch (error: any) {
      const fullOutput = ((error?.stdout || '') + '\n' + (error?.stderr || '')).trim();
      const errorMessage = fullOutput || error?.message || 'Wrangler deployment failed';
      // Sanitize secrets from error output
      const sanitizedError = errorMessage
        .replace(new RegExp(this.CF_API_TOKEN, 'g'), '***')
        .replace(new RegExp(this.CF_ACCOUNT_ID, 'g'), '***');
      logger.error('Wrangler deploy failed', { error: sanitizedError.slice(-500) });

      return {
        success: false,
        error: sanitizedError,
      };
    }
  }

  /**
   * Ensure Cloudflare Pages project exists, create if not
   */
  private async ensurePagesProjectExists(projectName: string, envPrefix: string): Promise<void> {
    try {
      const createCommand = `${envPrefix} npx wrangler pages project create "${projectName}" --production-branch=main 2>&1`;

      logger.info('Creating Cloudflare Pages project', { projectName });

      const { stdout, stderr } = await execAsync(createCommand, {
        timeout: 30000,
        maxBuffer: 5 * 1024 * 1024,
      });

      const output = (stdout || '') + (stderr || '');
      logger.info('✅ Cloudflare Pages project created', { projectName, output: output.slice(-200) });
    } catch (error: any) {
      const output = (error?.stdout || '') + (error?.stderr || error?.message || '');

      // "already exists" or "already being used" → project is ready
      if (output.includes('already') || output.includes('exists') || output.includes('in use')) {
        logger.info('✅ Cloudflare Pages project already exists', { projectName });
        return;
      }

      // Real error — log it but don't throw (deploy will catch the actual failure)
      // Sanitize secrets from error output to prevent token leakage in logs
      const sanitizedOutput = output
        .replace(new RegExp(this.CF_API_TOKEN, 'g'), '***')
        .replace(new RegExp(this.CF_ACCOUNT_ID, 'g'), '***');
      logger.warn('⚠️ Cloudflare Pages project creation failed', {
        projectName,
        error: sanitizedOutput.slice(-300),
      });
    }
  }

  /**
   * Add custom domain to Cloudflare Pages project
   */
  private async addCustomDomain(projectName: string, domain: string): Promise<void> {
    try {
      // Check if domain already exists
      const checkResponse = await fetch(
        `${this.CF_API_BASE}/accounts/${this.CF_ACCOUNT_ID}/pages/projects/${projectName}/domains`,
        {
          headers: { Authorization: `Bearer ${this.CF_API_TOKEN}` },
        }
      );

      if (checkResponse.ok) {
        const data = await checkResponse.json() as any;
        const existingDomains = data.result || [];
        
        if (existingDomains.some((d: any) => d.name === domain)) {
          logger.info('Custom domain already exists', { projectName, domain });
          return;
        }
      }

      // Add custom domain
      const response = await fetch(
        `${this.CF_API_BASE}/accounts/${this.CF_ACCOUNT_ID}/pages/projects/${projectName}/domains`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.CF_API_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ name: domain }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        logger.warn('Failed to add custom domain (non-blocking)', {
          projectName,
          domain,
          error: errorData,
        });
        return;
      }

      logger.info('Added custom domain to project', { projectName, domain });

    } catch (error) {
      logger.warn('Failed to add custom domain (non-blocking)', {
        projectName,
        domain,
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  /**
   * Change subdomain for an existing deployment.
   * Creates new CF project, deploys files, adds custom domain, deletes old project.
   */
  async changeSubdomain(projectId: string, newSubdomain: string): Promise<CreateDeploymentResult> {
    try {
      const sanitized = this.sanitizeSubdomain(newSubdomain);
      if (!sanitized) {
        return { success: false, error: 'Invalid subdomain' };
      }

      // Check availability
      const available = await this.isSubdomainAvailable(sanitized, projectId);
      if (!available) {
        return { success: false, error: `Subdomain "${sanitized}" is already taken` };
      }

      // Find existing deployment
      const existing = await this.deploymentRepo.findOne({
        where: { projectId, status: 'live' },
        order: { createdAt: 'DESC' },
      });

      if (!existing) {
        return { success: false, error: 'No active deployment found for this project' };
      }

      const oldSubdomain = existing.subdomain;
      const oldCfProjectId = existing.cloudflareProjectId;

      // Get landing page HTML from deliverable content
      const deliverableRepo = AppDataSource.getRepository(Deliverable);
      const deliverable = await deliverableRepo
        .createQueryBuilder('d')
        .innerJoin('d.task', 't')
        .innerJoin('t.project', 'p')
        .where('p.id = :projectId', { projectId })
        .andWhere('d.type IN (:...types)', { types: ['landing_page', 'multi_page_website'] })
        .orderBy('d.createdAt', 'DESC')
        .getOne();

      if (!deliverable) {
        return { success: false, error: 'No landing page deliverable found for this project' };
      }

      // Extract files from deliverable content
      let files: DeploymentFile[] = [];

      // Multi-page websites store all files in formats.code.files
      const codeFiles = deliverable.content?.formats?.code?.files;
      if (codeFiles && Array.isArray(codeFiles) && codeFiles.length > 0) {
        files = codeFiles.map((f: any) => ({
          path: f.filename || f.path || 'index.html',
          content: f.content,
        }));
      } else {
        // Single-page: extract HTML from formats.html or raw data
        const htmlContent = deliverable.content?.formats?.html
          || (typeof deliverable.content?.data === 'string' ? deliverable.content.data : null);

        if (!htmlContent) {
          return { success: false, error: 'Could not extract HTML content from deliverable' };
        }
        files = [{ path: 'index.html', content: htmlContent }];
      }

      // Create new CF project and deploy
      const newCfProjectName = `${this.CF_PROJECT_PREFIX}-${sanitized}`;
      const envPrefix = `CLOUDFLARE_API_TOKEN="${this.CF_API_TOKEN}" CLOUDFLARE_ACCOUNT_ID="${this.CF_ACCOUNT_ID}"`;
      const tempDir = await this.createTempDeploymentDir(sanitized, files);

      try {
        await this.ensurePagesProjectExists(newCfProjectName, envPrefix);

        const deployResult = await this.deployWithWrangler(newCfProjectName, tempDir);
        if (!deployResult.success) {
          return { success: false, error: deployResult.error || 'Failed to deploy to new subdomain' };
        }

        // Add custom domain
        const newDomain = `${sanitized}.${this.CF_PAGES_DOMAIN}`;
        await this.addCustomDomain(newCfProjectName, newDomain);

        const newUrl = `https://${newDomain}`;

        // Update deployment record
        existing.subdomain = sanitized;
        existing.cloudflareProjectId = newCfProjectName;
        existing.cloudflareDeploymentId = deployResult.deploymentId || null;
        existing.deploymentUrl = newUrl;
        existing.lastDeployedAt = new Date();
        existing.buildLogs = [
          ...(existing.buildLogs || []),
          { timestamp: new Date().toISOString(), message: `Subdomain changed: ${oldSubdomain} → ${sanitized}` },
          { timestamp: new Date().toISOString(), message: `Live at: ${newUrl}` },
        ];
        await this.deploymentRepo.save(existing);

        // Update project websiteUrl
        await this.projectRepo.update(projectId, { websiteUrl: newUrl } as any);

        // Delete old CF project
        if (oldCfProjectId && oldCfProjectId !== newCfProjectName) {
          try {
            await this.deleteCloudflareProject(oldCfProjectId);
            logger.info('Deleted old Cloudflare project', { oldCfProjectId });
          } catch (err) {
            logger.warn('Failed to delete old Cloudflare project (non-blocking)', {
              oldCfProjectId,
              error: err instanceof Error ? err.message : 'Unknown',
            });
          }
        }

        logger.info('✅ Subdomain changed successfully', {
          projectId,
          oldSubdomain,
          newSubdomain: sanitized,
          newUrl,
        });

        return { success: true, deployment: existing, deploymentUrl: newUrl };
      } finally {
        await this.cleanupTempDir(tempDir);
      }

    } catch (error) {
      logger.error('Failed to change subdomain', {
        projectId,
        newSubdomain,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Get deployment status
   */
  async getDeploymentStatus(deploymentId: string): Promise<DeploymentStatusResult> {
    const deployment = await this.deploymentRepo.findOne({
      where: { id: deploymentId },
    });

    if (!deployment) {
      return { status: 'failed', error: 'Deployment not found' };
    }

    return {
      status: deployment.status,
      url: deployment.deploymentUrl,
    };
  }

  /**
   * Get deployment by project ID
   */
  async getDeploymentByProject(projectId: string): Promise<ProjectDeployment | null> {
    return this.deploymentRepo.findOne({
      where: { projectId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Check if subdomain is available
   */
  async isSubdomainAvailable(subdomain: string, excludeProjectId?: string): Promise<boolean> {
    const clean = this.sanitizeSubdomain(subdomain);
    const existing = await this.deploymentRepo.findOne({
      where: { subdomain: clean },
    });
    
    if (!existing) return true;
    if (excludeProjectId && existing.projectId === excludeProjectId) return true;
    return false;
  }

  /**
   * 🔄 Update existing deployment with new files
   * 
   * This re-deploys the website with updated content while keeping
   * the same subdomain. Useful for website edits/updates.
   */
  async updateDeployment(
    projectId: string,
    files: DeploymentFile[],
    options?: {
      specificPages?: string[];  // Only update specific pages (future feature)
      preserveOther?: boolean;    // Keep other files (future feature)
    }
  ): Promise<CreateDeploymentResult> {
    logger.info('🔄 Updating deployment', { projectId, fileCount: files.length });

    // Get existing deployment
    const existingDeployment = await this.deploymentRepo.findOne({
      where: { projectId },
      order: { createdAt: 'DESC' },
    });

    if (!existingDeployment) {
      logger.warn('No existing deployment found for update, creating new', { projectId });
      return this.createDeployment(projectId, null, files);
    }

    const subdomain = existingDeployment.subdomain;
    let tempDir: string | undefined;

    try {
      // Create temp directory with new files
      tempDir = await this.createTempDeploymentDir(subdomain, files);

      // Deploy with wrangler (re-deploy to same project)
      // IMPORTANT: Must use same project name format as createDeployment
      const cfProjectName = `${this.CF_PROJECT_PREFIX}-${subdomain}`;
      const deployResult = await this.deployWithWrangler(cfProjectName, tempDir);

      if (!deployResult.success) {
        return { success: false, error: deployResult.error };
      }

      // Update deployment record
      existingDeployment.status = 'live';
      existingDeployment.updatedAt = new Date();
      
      // Track version history
      if (!existingDeployment.siteConfig) {
        existingDeployment.siteConfig = {};
      }
      const version = ((existingDeployment.siteConfig as any).version || 0) + 1;
      (existingDeployment.siteConfig as any).version = version;
      (existingDeployment.siteConfig as any).lastUpdated = new Date().toISOString();
      (existingDeployment.siteConfig as any).fileCount = files.length;

      await this.deploymentRepo.save(existingDeployment);

      const deploymentUrl = `https://${subdomain}.${this.CF_PAGES_DOMAIN}`;

      logger.info('✅ Deployment updated successfully', {
        projectId,
        subdomain,
        version,
        url: deploymentUrl,
      });

      return {
        success: true,
        deployment: existingDeployment,
        deploymentUrl,
        pagesDevUrl: deployResult.pagesDevUrl,
      };

    } catch (error) {
      logger.error('❌ Deployment update failed', {
        projectId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    } finally {
      if (tempDir) {
        await this.cleanupTempDir(tempDir);
      }
    }
  }

  /**
   * 📄 Get deployed files for a project
   * 
   * Retrieves the last deployed files from Cloudflare (if possible)
   * or from the stored deliverable content.
   */
  async getDeployedContent(projectId: string): Promise<{
    files: DeploymentFile[];
    deployment: ProjectDeployment | null;
    url: string | null;
  }> {
    const deployment = await this.deploymentRepo.findOne({
      where: { projectId, status: 'live' },
      order: { createdAt: 'DESC' },
    });

    if (!deployment) {
      return { files: [], deployment: null, url: null };
    }

    // Note: Cloudflare doesn't provide a direct API to get deployed files
    // So we return deployment info and files should be fetched from deliverable
    const url = `https://${deployment.subdomain}.${this.CF_PAGES_DOMAIN}`;

    return {
      files: [],  // Files should be fetched from deliverable content
      deployment,
      url,
    };
  }

  /**
   * Delete deployment
   */
  async deleteDeployment(deploymentId: string): Promise<boolean> {
    const deployment = await this.deploymentRepo.findOne({
      where: { id: deploymentId },
    });

    if (!deployment) return false;

    // Delete Cloudflare project
    if (deployment.cloudflareProjectId) {
      try {
        await this.deleteCloudflareProject(deployment.cloudflareProjectId);
      } catch (error) {
        logger.warn('Failed to delete Cloudflare project', {
          cloudflareProjectId: deployment.cloudflareProjectId,
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    deployment.status = 'deleted';
    await this.deploymentRepo.save(deployment);
    return true;
  }

  /**
   * Delete Cloudflare Pages project
   */
  private async deleteCloudflareProject(projectName: string): Promise<void> {
    const response = await fetch(
      `${this.CF_API_BASE}/accounts/${this.CF_ACCOUNT_ID}/pages/projects/${projectName}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${this.CF_API_TOKEN}` },
      }
    );

    if (!response.ok) {
      throw new Error('Failed to delete Cloudflare project');
    }
  }
}

export const deploymentService = new DeploymentService();
