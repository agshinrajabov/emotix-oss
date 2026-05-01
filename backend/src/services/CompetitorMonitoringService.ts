import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';
import { ProjectPulse } from '../models/ProjectPulse';
import { AutonomousTask } from '../models/AutonomousTask';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';

/**
 * 🔍 COMPETITOR MONITORING SERVICE
 * 
 * Monitors competitor products and detects changes that might
 * require action. Triggers autonomous tasks when significant changes detected.
 * 
 * Features:
 * - AI-powered competitor analysis
 * - Change detection (new features, pricing changes, etc.)
 * - Automatic task generation based on findings
 * - Integration with ProjectPulse for reporting
 */

export interface CompetitorInfo {
  name: string;
  url?: string;
  description?: string;
  lastChecked?: string;
}

export interface CompetitorChange {
  competitorName: string;
  changeType: 'new_feature' | 'pricing_change' | 'design_update' | 'content_change' | 'product_launch';
  description: string;
  significance: 'low' | 'medium' | 'high' | 'critical';
  detectedAt: string;
  suggestedAction?: string;
}

export interface CompetitorReport {
  projectId: string;
  competitors: CompetitorInfo[];
  changes: CompetitorChange[];
  summary: string;
  actionRequired: boolean;
  generatedAt: string;
}

class CompetitorMonitoringService {
  private projectRepo = AppDataSource.getRepository(Project);
  private pulseRepo = AppDataSource.getRepository(ProjectPulse);
  private taskRepo = AppDataSource.getRepository(AutonomousTask);

  /**
   * 🔄 Monitor competitors for a project
   */
  async monitorCompetitors(projectId: string): Promise<CompetitorReport> {
    logger.info('🔍 [CompetitorMonitor] Starting competitor analysis', { projectId });

    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: ['workspace'],
    });

    if (!project) {
      throw new Error(`Project not found: ${projectId}`);
    }

    // Get competitors from project context or previous pulse
    const competitors = await this.getProjectCompetitors(project);

    if (competitors.length === 0) {
      logger.info('⏭️ [CompetitorMonitor] No competitors defined for project', { projectId });
      return {
        projectId,
        competitors: [],
        changes: [],
        summary: 'No competitors defined for monitoring.',
        actionRequired: false,
        generatedAt: new Date().toISOString(),
      };
    }

    // Analyze competitors using AI
    const changes = await this.analyzeCompetitorsWithAI(project, competitors);

    // Generate report
    const report = await this.generateReport(projectId, competitors, changes);

    // Create autonomous tasks for significant changes
    if (changes.some(c => c.significance === 'high' || c.significance === 'critical')) {
      await this.createActionTasks(project, changes);
    }

    logger.info('✅ [CompetitorMonitor] Analysis complete', {
      projectId,
      competitorCount: competitors.length,
      changesDetected: changes.length,
      actionRequired: report.actionRequired,
    });

    return report;
  }

  /**
   * 📋 Get competitors for a project
   */
  private async getProjectCompetitors(project: Project): Promise<CompetitorInfo[]> {
    // Try to get from latest pulse
    const latestPulse = await this.pulseRepo.findOne({
      where: { projectId: project.id },
      order: { createdAt: 'DESC' },
    });

    const metrics = latestPulse?.metrics as any;
    if (metrics?.competitors?.significantChanges && Array.isArray(metrics.competitors.significantChanges)) {
      // Extract competitor names from significant changes
      const competitorNames = new Set<string>();
      for (const change of metrics.competitors.significantChanges) {
        const match = change.match(/^([^:]+):/);
        if (match) competitorNames.add(match[1].trim());
      }
      return Array.from(competitorNames).map(name => ({ name }));
    }

    // Extract from project description using AI
    if (project.description) {
      return await this.extractCompetitorsFromContext(project);
    }

    return [];
  }

  /**
   * 🤖 Extract competitors from project context using AI
   */
  private async extractCompetitorsFromContext(project: Project): Promise<CompetitorInfo[]> {
    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'Extract competitors',
        taskDescription: 'Identify main competitors from project context',
        workspaceId: project.workspace?.id,
        systemPrompt: `You are a market analyst. Extract the main competitors mentioned or implied in the project context.

Return JSON array: [{ "name": "Competitor Name", "description": "Brief description" }]
Return empty array [] if no competitors can be identified.
Maximum 5 competitors.`,
        userPrompt: `Project: ${project.name}
Description: ${project.description || 'N/A'}

Identify 3-5 main competitors for this project.`,
        priority: 'speed',
        jsonMode: true,
      });

      const competitors = JSON.parse(response.content || '[]');
      return Array.isArray(competitors) ? competitors.slice(0, 5) : [];
    } catch (error) {
      logger.warn('Failed to extract competitors from context', { error });
      return [];
    }
  }

  /**
   * 🔍 Analyze all competitors using AI (simulated - would use real data in production)
   */
  private async analyzeCompetitorsWithAI(
    project: Project,
    competitors: CompetitorInfo[]
  ): Promise<CompetitorChange[]> {
    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'Analyze competitor landscape',
        taskDescription: `Analyze competitors for ${project.name}`,
        workspaceId: project.workspace?.id,
        systemPrompt: `You are a competitive intelligence analyst. Based on your knowledge, identify any recent significant changes from these competitors.

Return JSON array of changes:
[{
  "competitorName": "Name",
  "changeType": "new_feature" | "pricing_change" | "design_update" | "content_change" | "product_launch",
  "description": "Brief description of the change",
  "significance": "low" | "medium" | "high" | "critical",
  "suggestedAction": "What the project should consider doing in response"
}]

Return empty array [] if no significant recent changes.
Be realistic - only include changes you are reasonably confident about.
Focus on changes from the last 3-6 months.`,
        userPrompt: `Our Project: ${project.name}
Our Description: ${project.description || 'N/A'}

Competitors to analyze:
${competitors.map(c => `- ${c.name}: ${c.description || 'N/A'}`).join('\n')}

Identify any significant recent changes or updates from these competitors.`,
        priority: 'quality',
        jsonMode: true,
      });

      const changes = JSON.parse(response.content || '[]');
      
      if (!Array.isArray(changes)) return [];
      
      return changes.map(change => ({
        competitorName: change.competitorName,
        changeType: change.changeType,
        description: change.description,
        significance: change.significance,
        detectedAt: new Date().toISOString(),
        suggestedAction: change.suggestedAction,
      }));

    } catch (error) {
      logger.error('Failed to analyze competitors', {
        projectId: project.id,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return [];
    }
  }

  /**
   * 📊 Generate competitor report
   */
  private async generateReport(
    projectId: string,
    competitors: CompetitorInfo[],
    changes: CompetitorChange[]
  ): Promise<CompetitorReport> {
    const significantChanges = changes.filter(
      c => c.significance === 'high' || c.significance === 'critical'
    );

    let summary = '';
    
    if (changes.length === 0) {
      summary = 'No significant competitor changes detected.';
    } else {
      summary = `Detected ${changes.length} change(s) across ${competitors.length} competitors. ` +
        `${significantChanges.length} require attention.`;
    }

    return {
      projectId,
      competitors,
      changes,
      summary,
      actionRequired: significantChanges.length > 0,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * 🎯 Create autonomous tasks for significant changes
   */
  private async createActionTasks(
    project: Project,
    changes: CompetitorChange[]
  ): Promise<void> {
    const significantChanges = changes.filter(
      c => c.significance === 'high' || c.significance === 'critical'
    );

    // Get workspace ID from project
    const workspaceId = (project as any).workspaceId;
    if (!workspaceId) {
      logger.warn('Cannot create action tasks: project has no workspaceId');
      return;
    }

    for (const change of significantChanges) {
      try {
        const task = this.taskRepo.create({
          workspaceId,
          projectId: project.id,
          type: 'analysis' as const,
          title: `Respond to ${change.competitorName}: ${change.changeType.replace(/_/g, ' ')}`,
          description: `${change.description}\n\nSuggested action: ${change.suggestedAction || 'Review and respond to this competitor update.'}`,
          priority: change.significance === 'critical' ? 90 : 70,
          status: 'suggested' as const,
          reasoning: `Competitor monitoring detected a ${change.significance} priority change from ${change.competitorName}. This ${change.changeType.replace(/_/g, ' ')} may impact our market position.`,
        });

        await this.taskRepo.save(task);

        logger.info('📋 [CompetitorMonitor] Created action task', {
          projectId: project.id,
          taskId: task.id,
          competitor: change.competitorName,
        });
      } catch (error) {
        logger.error('Failed to create action task', {
          projectId: project.id,
          change,
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }
  }

  /**
   * 🔄 Schedule periodic monitoring for all active projects
   */
  async runScheduledMonitoring(): Promise<{ projectsMonitored: number; changesFound: number }> {
    logger.info('🔄 [CompetitorMonitor] Starting scheduled monitoring run');

    // Get all active projects with workspaces
    const projects = await this.projectRepo.find({
      relations: ['workspace'],
      take: 50, // Limit to avoid overload
    });

    let monitored = 0;
    let changesFound = 0;

    for (const project of projects) {
      try {
        const report = await this.monitorCompetitors(project.id);
        monitored++;
        changesFound += report.changes.length;
        
        // Rate limit between projects - 3 seconds
        await new Promise(resolve => setTimeout(resolve, 3000));
      } catch (error) {
        logger.warn('Failed to monitor project', {
          projectId: project.id,
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    logger.info('✅ [CompetitorMonitor] Scheduled monitoring complete', {
      projectsMonitored: monitored,
      changesFound,
    });

    return { projectsMonitored: monitored, changesFound };
  }
}

export const competitorMonitoringService = new CompetitorMonitoringService();
