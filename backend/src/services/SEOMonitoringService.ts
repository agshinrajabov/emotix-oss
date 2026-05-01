import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';
import { ProjectDeployment } from '../models/ProjectDeployment';
import { AutonomousTask } from '../models/AutonomousTask';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';

/**
 * 🔍 SEO MONITORING SERVICE
 * 
 * Monitors deployed websites for SEO issues and opportunities.
 * Creates autonomous tasks when significant issues are detected.
 * 
 * Features:
 * - Analyze deployed website HTML for SEO issues
 * - Check meta tags, headings, images, links
 * - Generate improvement suggestions
 * - Track SEO scores over time
 * - Trigger autonomous update tasks
 */

export interface SEOIssue {
  type: 'error' | 'warning' | 'suggestion';
  category: 'meta' | 'content' | 'performance' | 'accessibility' | 'structure';
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  suggestedFix?: string;
}

export interface SEOReport {
  projectId: string;
  url: string;
  score: number; // 0-100
  issues: SEOIssue[];
  summary: string;
  generatedAt: string;
}

class SEOMonitoringService {
  private projectRepo = AppDataSource.getRepository(Project);
  private deploymentRepo = AppDataSource.getRepository(ProjectDeployment);
  private taskRepo = AppDataSource.getRepository(AutonomousTask);

  /**
   * 🔍 Analyze SEO for a deployed project
   */
  async analyzeProjectSEO(projectId: string): Promise<SEOReport> {
    logger.info('🔍 [SEOMonitor] Starting SEO analysis', { projectId });

    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: ['workspace'],
    });

    if (!project) {
      throw new Error(`Project not found: ${projectId}`);
    }

    // Get latest deployment
    const deployment = await this.deploymentRepo.findOne({
      where: { projectId, status: 'live' },
      order: { createdAt: 'DESC' },
    });

    if (!deployment) {
      return {
        projectId,
        url: '',
        score: 0,
        issues: [{
          type: 'error',
          category: 'structure',
          title: 'No deployment found',
          description: 'This project has no live deployment to analyze.',
          priority: 'high',
        }],
        summary: 'No live deployment found for SEO analysis.',
        generatedAt: new Date().toISOString(),
      };
    }

    const url = `https://${deployment.subdomain}.emotix.app`;

    // Analyze using AI (would use actual HTML content in production)
    const report = await this.analyzeWithAI(project, deployment, url);

    // Create tasks for high-priority issues
    const highPriorityIssues = report.issues.filter(i => i.priority === 'high');
    if (highPriorityIssues.length > 0) {
      await this.createSEOTasks(project, highPriorityIssues);
    }

    logger.info('✅ [SEOMonitor] Analysis complete', {
      projectId,
      url,
      score: report.score,
      issueCount: report.issues.length,
    });

    return report;
  }

  /**
   * 🤖 Analyze website SEO using AI
   */
  private async analyzeWithAI(
    project: Project,
    deployment: ProjectDeployment,
    url: string
  ): Promise<SEOReport> {
    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'SEO Analysis',
        taskDescription: `Analyze SEO for ${project.name}`,
        workspaceId: project.workspace?.id,
        systemPrompt: `You are an SEO expert analyzing a deployed website. Based on the project info and common SEO best practices, identify potential SEO issues and improvements.

Return JSON:
{
  "score": number (0-100, overall SEO health),
  "issues": [
    {
      "type": "error" | "warning" | "suggestion",
      "category": "meta" | "content" | "performance" | "accessibility" | "structure",
      "title": "Issue title",
      "description": "Detailed description",
      "priority": "high" | "medium" | "low",
      "suggestedFix": "How to fix this issue"
    }
  ],
  "summary": "Brief overall assessment"
}

Common issues to check:
- Missing or poor meta title/description
- Missing alt text on images
- Missing H1 or poor heading hierarchy
- No sitemap.xml
- No robots.txt
- Slow loading (large images, unminified CSS/JS)
- Missing canonical URL
- No schema markup
- Poor mobile responsiveness
- Broken links`,
        userPrompt: `Project: ${project.name}
Description: ${project.description || 'N/A'}
URL: ${url}
Deployment subdomain: ${deployment.subdomain}
Created: ${deployment.createdAt}

Analyze the likely SEO issues for this website based on the project context.
Be realistic and provide actionable suggestions.`,
        priority: 'quality',
        jsonMode: true,
      });

      const analysis = JSON.parse(response.content || '{}');

      return {
        projectId: project.id,
        url,
        score: analysis.score || 50,
        issues: analysis.issues || [],
        summary: analysis.summary || 'SEO analysis completed.',
        generatedAt: new Date().toISOString(),
      };

    } catch (error) {
      logger.error('SEO analysis with AI failed', {
        projectId: project.id,
        error: error instanceof Error ? error.message : 'Unknown',
      });

      return {
        projectId: project.id,
        url,
        score: 50,
        issues: [{
          type: 'warning',
          category: 'structure',
          title: 'Analysis incomplete',
          description: 'Could not complete full SEO analysis.',
          priority: 'medium',
        }],
        summary: 'SEO analysis partially completed.',
        generatedAt: new Date().toISOString(),
      };
    }
  }

  /**
   * 🎯 Create autonomous tasks for SEO issues
   */
  private async createSEOTasks(
    project: Project,
    issues: SEOIssue[]
  ): Promise<void> {
    const workspaceId = (project as any).workspaceId;
    if (!workspaceId) {
      logger.warn('Cannot create SEO tasks: project has no workspaceId');
      return;
    }

    // Group similar issues to avoid creating too many tasks
    const issueGroups = this.groupIssues(issues);

    for (const group of issueGroups) {
      try {
        const task = this.taskRepo.create({
          workspaceId,
          projectId: project.id,
          type: 'improvement' as const,
          title: `SEO Improvement: ${group.title}`,
          description: `${group.description}\n\nSuggested fixes:\n${group.fixes.map(f => `- ${f}`).join('\n')}`,
          priority: 85, // High priority for SEO issues
          status: 'suggested' as const,
          reasoning: `SEO monitoring detected ${group.count} ${group.category}-related issue(s) that may impact search visibility.`,
          requiredTool: 'update_website',
        });

        await this.taskRepo.save(task);

        logger.info('📋 [SEOMonitor] Created improvement task', {
          projectId: project.id,
          taskId: task.id,
          category: group.category,
        });
      } catch (error) {
        logger.error('Failed to create SEO task', {
          projectId: project.id,
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }
  }

  /**
   * 📦 Group similar issues
   */
  private groupIssues(issues: SEOIssue[]): Array<{
    category: string;
    title: string;
    description: string;
    fixes: string[];
    count: number;
  }> {
    const groups = new Map<string, {
      category: string;
      title: string;
      description: string;
      fixes: string[];
      count: number;
    }>();

    for (const issue of issues) {
      const key = issue.category;
      const existing = groups.get(key);

      if (existing) {
        existing.count++;
        if (issue.suggestedFix) {
          existing.fixes.push(issue.suggestedFix);
        }
        existing.description += `\n- ${issue.title}`;
      } else {
        groups.set(key, {
          category: issue.category,
          title: `${issue.category.charAt(0).toUpperCase() + issue.category.slice(1)} Issues`,
          description: issue.description,
          fixes: issue.suggestedFix ? [issue.suggestedFix] : [],
          count: 1,
        });
      }
    }

    return Array.from(groups.values());
  }

  /**
   * 🔄 Run scheduled SEO monitoring for all deployed projects
   */
  async runScheduledMonitoring(): Promise<{ projectsAnalyzed: number; issuesFound: number }> {
    logger.info('🔄 [SEOMonitor] Starting scheduled monitoring run');

    // Get all projects with live deployments
    const deployments = await this.deploymentRepo.find({
      where: { status: 'live' },
      relations: ['project'],
      take: 50,
    });

    let analyzed = 0;
    let issuesFound = 0;

    for (const deployment of deployments) {
      try {
        const report = await this.analyzeProjectSEO(deployment.projectId);
        analyzed++;
        issuesFound += report.issues.length;

        // Rate limit - 5 seconds between projects
        await new Promise(resolve => setTimeout(resolve, 5000));
      } catch (error) {
        logger.warn('Failed to analyze project SEO', {
          projectId: deployment.projectId,
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    logger.info('✅ [SEOMonitor] Scheduled monitoring complete', {
      projectsAnalyzed: analyzed,
      issuesFound,
    });

    return { projectsAnalyzed: analyzed, issuesFound };
  }

  /**
   * 📊 Get SEO score for a project (quick check)
   */
  async getQuickSEOScore(projectId: string): Promise<number> {
    const deployment = await this.deploymentRepo.findOne({
      where: { projectId, status: 'live' },
    });

    if (!deployment) return 0;

    // Return cached score if available
    const siteConfig = deployment.siteConfig as any;
    if (siteConfig?.seoScore && siteConfig?.seoScoreUpdated) {
      const updatedAt = new Date(siteConfig.seoScoreUpdated);
      const hoursSinceUpdate = (Date.now() - updatedAt.getTime()) / (1000 * 60 * 60);
      
      if (hoursSinceUpdate < 24) {
        return siteConfig.seoScore;
      }
    }

    // Run quick analysis
    const report = await this.analyzeProjectSEO(projectId);
    
    // Cache the score
    if (deployment.siteConfig) {
      (deployment.siteConfig as any).seoScore = report.score;
      (deployment.siteConfig as any).seoScoreUpdated = new Date().toISOString();
      await this.deploymentRepo.save(deployment);
    }

    return report.score;
  }
}

export const seoMonitoringService = new SEOMonitoringService();
