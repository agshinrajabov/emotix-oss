import { AppDataSource } from '../config/database';
import { BackgroundAgent, BackgroundAgentType } from '../models/BackgroundAgent';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { Workspace } from '../models/Workspace';
import { MarketWatch } from '../models/MarketWatch';
import { ValidationReport } from '../models/ValidationReport';
import { CostTrackingService } from '../services/CostTrackingService';
import { MarketWatchService } from './MarketWatchService';
import { emailService } from './EmailService';
import { emitToWorkspace } from '../websocket/WebSocketService';
import backgroundAgentQueue from '../config/queue';
import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { executeMarketValidation } from '../tools/marketValidationTool';

interface JobResult {
  status: 'success' | 'failed' | 'partial';
  summary: string;
  insights: string[];
  tasksCreated: number;
  tokensUsed: number;
  promptTokens?: number;
  completionTokens?: number;
  costUSD: number;
  model?: string;
  error?: string;
}

/**
 * BackgroundAgentService
 * Manages autonomous background agents that work 24/7
 * - Schedules and executes background jobs
 * - Tracks costs and performance
 * - Generates proactive insights
 */
export class BackgroundAgentService {
  /**
   * Initialize a new background agent for a workspace
   */
  static async createAgent(
    workspaceId: string,
    type: BackgroundAgentType,
    config: Partial<BackgroundAgent['config']>
  ): Promise<BackgroundAgent> {
    const agentRepo = AppDataSource.getRepository(BackgroundAgent);

    // Default configurations per agent type
    const defaultConfigs = {
      project_monitor: {
        name: 'Project Monitor',
        description: 'Monitors project health, tracks deadlines, and identifies blockers',
        schedule: '0 9 * * 1', // Every Monday 9 AM
        config: {
          scope: { includeAllProjects: true },
          frequency: { maxJobsPerDay: 1 },
          permissions: {
            canCreateTasks: false,
            canSendNotifications: true,
            requiresApproval: false,
          },
          costLimits: { maxTokensPerJob: 5000, maxCostPerDay: 50 },
          notifications: { email: true, inApp: true },
        },
      },
      market_researcher: {
        name: 'Market Researcher',
        description: 'Researches market trends, competitor updates, and industry insights',
        schedule: '0 0 * * 0', // Every Sunday midnight
        config: {
          scope: { includeAllProjects: true },
          frequency: { maxJobsPerDay: 1, minHoursBetweenJobs: 24 },
          permissions: {
            canCreateTasks: true,
            canSendNotifications: true,
            requiresApproval: true,
          },
          costLimits: { maxTokensPerJob: 10000, maxCostPerDay: 100 },
          notifications: { email: true, inApp: true },
        },
      },
      competitor_analyzer: {
        name: 'Competitor Analyzer',
        description: 'Tracks competitor activities and feature launches',
        schedule: '0 0 * * 3', // Every Wednesday midnight
        config: {
          scope: { includeAllProjects: true },
          frequency: { maxJobsPerDay: 1 },
          permissions: {
            canCreateTasks: true,
            canSendNotifications: true,
            requiresApproval: true,
          },
          costLimits: { maxTokensPerJob: 8000, maxCostPerDay: 80 },
          notifications: { email: true, inApp: true },
        },
      },
      trend_detector: {
        name: 'Trend Detector',
        description: 'Identifies emerging UX/product trends and opportunities',
        schedule: '0 0 1 * *', // First day of every month
        config: {
          scope: { includeAllProjects: true },
          frequency: { maxJobsPerDay: 1 },
          permissions: {
            canCreateTasks: true,
            canSendNotifications: true,
            requiresApproval: true,
          },
          costLimits: { maxTokensPerJob: 12000, maxCostPerDay: 120 },
          notifications: { email: true, inApp: true },
        },
      },
    };

    const defaults = defaultConfigs[type];
    const agent = agentRepo.create({
      workspaceId,
      type,
      name: defaults.name,
      description: defaults.description,
      schedule: defaults.schedule,
      status: 'active',
      config: { ...defaults.config, ...config },
      stats: {
        totalJobsRun: 0,
        totalTasksCreated: 0,
        totalInsightsGenerated: 0,
        totalTokensUsed: 0,
        totalCostUSD: 0,
        avgJobDurationMs: 0,
      },
    });

    await agentRepo.save(agent);

    // Schedule the job
    await this.scheduleAgent(agent);

    logger.info('Background agent created', {
      agentId: agent.id,
      type: agent.type,
      workspaceId,
    });

    return agent;
  }

  /**
   * Schedule an agent's job in Bull queue
   */
  static async scheduleAgent(agent: BackgroundAgent): Promise<void> {
    if (agent.status !== 'active') {
      logger.info('Agent not active, skipping schedule', { agentId: agent.id });
      return;
    }

    await backgroundAgentQueue.add(
      'execute-agent',
      {
        agentId: agent.id,
        workspaceId: agent.workspaceId,
        agentType: agent.type,
      },
      {
        repeat: { cron: agent.schedule },
        jobId: `agent-${agent.id}`,
      }
    );

    logger.info('Agent scheduled', {
      agentId: agent.id,
      schedule: agent.schedule,
    });
  }

  /**
   * Pause an agent (user can disable background work)
   */
  static async pauseAgent(agentId: string): Promise<BackgroundAgent> {
    const agentRepo = AppDataSource.getRepository(BackgroundAgent);
    const agent = await agentRepo.findOne({ where: { id: agentId } });

    if (!agent) {
      throw new Error('Agent not found');
    }

    agent.status = 'paused';
    await agentRepo.save(agent);

    // Remove from queue
    const job = await backgroundAgentQueue.getRepeatableJobs();
    const jobToRemove = job.find(j => j.id === `agent-${agentId}`);
    if (jobToRemove) {
      await backgroundAgentQueue.removeRepeatableByKey(jobToRemove.key);
    }

    logger.info('Agent paused', { agentId });

    return agent;
  }

  /**
   * Resume a paused agent
   */
  static async resumeAgent(agentId: string): Promise<BackgroundAgent> {
    const agentRepo = AppDataSource.getRepository(BackgroundAgent);
    const agent = await agentRepo.findOne({ where: { id: agentId } });

    if (!agent) {
      throw new Error('Agent not found');
    }

    agent.status = 'active';
    await agentRepo.save(agent);

    // Re-schedule
    await this.scheduleAgent(agent);

    logger.info('Agent resumed', { agentId });

    return agent;
  }

  /**
   * Execute a background agent job
   */
  static async executeAgent(agentId: string): Promise<JobResult> {
    const startTime = Date.now();
    const agentRepo = AppDataSource.getRepository(BackgroundAgent);
    const agent = await agentRepo.findOne({
      where: { id: agentId },
      relations: ['workspace'],
    });

    if (!agent) {
      throw new Error('Agent not found');
    }

    if (agent.status !== 'active') {
      throw new Error('Agent is not active');
    }

    logger.info('Executing background agent', {
      agentId: agent.id,
      type: agent.type,
      workspaceId: agent.workspaceId,
    });

    try {
      // Execute based on agent type
      let result: JobResult;
      switch (agent.type) {
        case 'project_monitor':
          result = await this.executeProjectMonitor(agent);
          break;
        case 'market_researcher':
          result = await this.executeMarketResearcherOrWatch(agent);
          break;
        case 'competitor_analyzer':
          result = await this.executeCompetitorAnalyzer(agent);
          break;
        case 'trend_detector':
          result = await this.executeTrendDetector(agent);
          break;
        default:
          throw new Error(`Unknown agent type: ${agent.type}`);
      }

      const duration = Date.now() - startTime;

      // Update agent stats
      agent.stats = {
        totalJobsRun: (agent.stats?.totalJobsRun || 0) + 1,
        lastJobRunAt: new Date().toISOString(),
        lastJobStatus: result.status,
        totalTasksCreated: (agent.stats?.totalTasksCreated || 0) + result.tasksCreated,
        totalInsightsGenerated: (agent.stats?.totalInsightsGenerated || 0) + result.insights.length,
        totalTokensUsed: (agent.stats?.totalTokensUsed || 0) + result.tokensUsed,
        totalCostUSD: agent.stats?.totalCostUSD || 0, // Cost tracked via CostTrackingService
        avgJobDurationMs: Math.round(
          ((agent.stats?.avgJobDurationMs || 0) * (agent.stats?.totalJobsRun || 0) + duration) /
            ((agent.stats?.totalJobsRun || 0) + 1)
        ),
      };

      agent.lastJobResult = {
        startedAt: new Date(startTime).toISOString(),
        completedAt: new Date().toISOString(),
        status: result.status,
        summary: result.summary,
        insights: result.insights,
        tasksCreated: result.tasksCreated,
        tokensUsed: result.tokensUsed,
      };

      await agentRepo.save(agent);

      // Track costs in analytics
      // ✅ Track cost using centralized CostTrackingService
      await CostTrackingService.logApiCall({
        workspaceId: agent.workspaceId,
        agentId: agent.id,
        apiType: 'agent_chat',
        model: result.model || 'gemini-2.0-flash',
        endpoint: '/chat/completions',
        inputTokens: result.promptTokens || Math.floor((result.tokensUsed || 0) * 0.4), // Estimate 40% input if not provided
        outputTokens: result.completionTokens || Math.ceil((result.tokensUsed || 0) * 0.6), // Estimate 60% output
        status: result.status === 'success' ? 'success' : 'error',
      });

      // Send notification to user
      if (agent.config?.notifications?.inApp) {
        emitToWorkspace(agent.workspaceId, 'background_agent_report', {
          agentId: agent.id,
          agentName: agent.name,
          summary: result.summary,
          insights: result.insights,
          tasksCreated: result.tasksCreated,
        });
      }

      // Send email notification if enabled
      if (agent.config?.notifications?.email) {
        try {
          // Get workspace and owner info for email
          const workspaceRepo = AppDataSource.getRepository(Workspace);
          
          const workspace = await workspaceRepo.findOne({
            where: { id: agent.workspaceId },
            relations: ['owner'],
          });

          if (workspace && workspace.owner) {
            await emailService.sendBackgroundAgentReport({
              userEmail: workspace.owner.email,
              agentName: agent.name,
              agentType: agent.type,
              summary: result.summary,
              insights: result.insights,
              tasksCreated: result.tasksCreated,
              workspaceName: workspace.name,
            });

            logger.info('Background agent email notification sent', {
              agentId: agent.id,
              userEmail: workspace.owner.email,
            });
          }
        } catch (emailError: any) {
          // Don't fail the job if email fails
          logger.error('Failed to send background agent email notification', {
            agentId: agent.id,
            error: emailError.message,
          });
        }
      }

      logger.info('Background agent execution completed', {
        agentId: agent.id,
        status: result.status,
        duration,
        tokensUsed: result.tokensUsed,
      });

      return result;
    } catch (error: any) {
      logger.error('Background agent execution failed', {
        agentId: agent.id,
        error: error.message,
      });

      agent.lastJobResult = {
        startedAt: new Date(startTime).toISOString(),
        completedAt: new Date().toISOString(),
        status: 'failed',
        summary: 'Job execution failed',
        insights: [],
        tasksCreated: 0,
        tokensUsed: 0,
        costUSD: 0,
        error: error.message,
      };

      await agentRepo.save(agent);

      throw error;
    }
  }

  /**
   * PROJECT MONITOR - Weekly health check
   * Monitors project health, tracks deadlines, and identifies blockers
   */
  private static async executeProjectMonitor(agent: BackgroundAgent): Promise<JobResult> {
    const projectRepo = AppDataSource.getRepository(Project);
    const taskRepo = AppDataSource.getRepository(Task);

    logger.info('🔍 Project Monitor: Starting analysis', { 
      workspaceId: agent.workspaceId,
      agentId: agent.id 
    });

    const projects = await projectRepo.find({
      where: { workspace: { id: agent.workspaceId } },
      relations: ['tasks'],
    });

    if (projects.length === 0) {
      return {
        status: 'success',
        summary: 'No projects to monitor yet. Create your first project to start tracking!',
        insights: [],
        tasksCreated: 0,
        tokensUsed: 0,
        costUSD: 0,
      };
    }

    const insights: string[] = [];
    let tokensUsed = 0;
    const now = new Date();

    // T015: Use already-loaded tasks from relations instead of N+1 queries
    for (const project of projects) {
      const tasks = (project.tasks || []).slice().sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      if (tasks.length === 0) continue;

      // Analyze task statuses
      const completedTasks = tasks.filter(t => t.status === 'completed');
      const inProgressTasks = tasks.filter(t => t.status === 'in_progress');
      const blockedTasks = tasks.filter(t => t.status === 'blocked');
      const pendingTasks = tasks.filter(t => t.status === 'pending');
      
      // Check for overdue tasks
      const overdueTasks = tasks.filter(
        t => t.deadline && new Date(t.deadline) < now && t.status !== 'completed'
      );
      
      // Check for soon-to-be-overdue tasks (within 3 days)
      const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
      const upcomingTasks = tasks.filter(
        t => t.deadline && 
             new Date(t.deadline) > now && 
             new Date(t.deadline) <= threeDaysFromNow &&
             t.status !== 'completed'
      );

      // Calculate completion rate
      const completionRate = (completedTasks.length / tasks.length) * 100;
      
      // Calculate velocity (tasks completed in last 7 days)
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const recentCompletions = completedTasks.filter(
        t => t.updatedAt && new Date(t.updatedAt) >= sevenDaysAgo
      );

      // Generate insights
      if (overdueTasks.length > 0) {
        insights.push(`⚠️ ${project.name}: ${overdueTasks.length} overdue task${overdueTasks.length > 1 ? 's' : ''} - immediate attention needed`);
      }

      if (upcomingTasks.length > 0) {
        insights.push(`⏰ ${project.name}: ${upcomingTasks.length} task${upcomingTasks.length > 1 ? 's' : ''} due within 3 days`);
      }

      if (blockedTasks.length > 0) {
        insights.push(`🚧 ${project.name}: ${blockedTasks.length} blocked task${blockedTasks.length > 1 ? 's' : ''} - review blockers`);
      }

      if (completionRate < 30 && tasks.length >= 5) {
        insights.push(`📉 ${project.name}: Low completion rate (${completionRate.toFixed(0)}%) - consider breaking down tasks`);
      }

      if (completionRate > 80 && tasks.length >= 5) {
        insights.push(`✅ ${project.name}: Excellent progress (${completionRate.toFixed(0)}% complete)`);
      }

      if (recentCompletions.length > 0) {
        insights.push(`🚀 ${project.name}: ${recentCompletions.length} task${recentCompletions.length > 1 ? 's' : ''} completed this week`);
      }

      if (inProgressTasks.length === 0 && pendingTasks.length > 0) {
        insights.push(`💡 ${project.name}: No tasks in progress - consider starting pending work`);
      }

      tokensUsed += 150; // Estimated tokens per project analysis
    }

    if (insights.length === 0) {
      insights.push('📊 All projects are on track - no critical issues detected');
    }

    // Generate AI-powered executive summary
    const summaryPrompt = `You are a project health analyst. Generate a brief, actionable executive summary for this weekly report:

**Projects Analyzed**: ${projects.length}
**Total Tasks**: ${projects.reduce((sum, p) => sum + (p.tasks?.length || 0), 0)}

**Key Insights**:
${insights.map((i, idx) => `${idx + 1}. ${i}`).join('\n')}

Provide:
1. Overall health status (1 sentence)
2. Top priority actions (2-3 bullet points)
3. Positive highlights (if any)

Keep it concise and actionable.`;

    // ✅ UnifiedAIService - DeepSeek for simple summary
    const aiResp = await UnifiedAIService.complete({
      taskTitle: 'Daily summary generation',
      taskDescription: 'Summarize daily insights',
      workspaceId: agent.workspaceId,
      systemPrompt: 'You are a UX research analyst.',
      userPrompt: summaryPrompt,
      priority: 'cost',
      temperature: 0.7,
    });

    tokensUsed += aiResp.inputTokens + aiResp.outputTokens;
    const promptTokens = aiResp.inputTokens || 0;
    const completionTokens = aiResp.outputTokens || 0;

    logger.info('✅ Project Monitor: Analysis complete', {
      projectsAnalyzed: projects.length,
      insightsGenerated: insights.length,
      tokensUsed,
      promptTokens,
      completionTokens,
    });

    return {
      status: 'success',
      summary: aiResp.content || 'Weekly project health check completed successfully',
      insights: insights.slice(0, 10), // Limit to top 10 insights
      tasksCreated: 0,
      tokensUsed,
      promptTokens,
      completionTokens,
      costUSD: 0, // Will be calculated by CostTrackingService
    };
  }

  /**
   * Dispatcher: check if this market_researcher agent is attached to a MarketWatch.
   * If so, run the market validation flow with change detection. Otherwise, run
   * the default market researcher logic.
   */
  private static async executeMarketResearcherOrWatch(agent: BackgroundAgent): Promise<JobResult> {
    const watchRepo = AppDataSource.getRepository(MarketWatch);
    const watch = await watchRepo.findOne({
      where: { backgroundAgentId: agent.id, status: 'active' as any },
    });

    if (watch) {
      return this.executeMarketWatchValidation(agent, watch);
    }

    return this.executeMarketResearcher(agent);
  }

  /**
   * MARKET WATCH VALIDATION — runs the validate_market tool, compares with
   * the previous report, creates alerts for detected changes.
   */
  private static async executeMarketWatchValidation(
    agent: BackgroundAgent,
    watch: MarketWatch,
  ): Promise<JobResult> {
    logger.info('Market Watch: Starting validation run', {
      watchId: watch.id,
      projectId: watch.projectId,
      agentId: agent.id,
    });

    // 1. Load the previous report (most recent completed one for this project)
    const reportRepo = AppDataSource.getRepository(ValidationReport);
    const previousReport = await reportRepo.findOne({
      where: { projectId: watch.projectId, status: 'completed' as any },
      order: { createdAt: 'DESC' },
    });

    // 2. Run validate_market tool
    const resultJson = await executeMarketValidation({
      ideaDescription: watch.ideaDescription,
      _workflowContext: {
        projectId: watch.projectId,
        workspaceId: watch.workspaceId,
        taskTitle: `Market Watch scan #${(watch.totalRuns || 0) + 1}`,
      },
    });

    let parsed: any;
    try {
      parsed = JSON.parse(resultJson);
    } catch {
      return {
        status: 'failed',
        summary: 'Market Watch validation failed to parse results.',
        insights: [],
        tasksCreated: 0,
        tokensUsed: 0,
        costUSD: 0,
        error: 'JSON parse error',
      };
    }

    if (parsed.error) {
      return {
        status: 'failed',
        summary: parsed.message || 'Market Watch validation failed.',
        insights: [],
        tasksCreated: 0,
        tokensUsed: 0,
        costUSD: 0,
        error: parsed.message,
      };
    }

    const newReportId = parsed.reportId;
    const insights: string[] = [];

    // 3. Run change detection if there is a previous report
    if (previousReport && newReportId) {
      try {
        const alerts = await MarketWatchService.runChangeDetectionAndAlert(
          watch.id,
          previousReport.id,
          newReportId,
        );

        for (const alert of alerts) {
          insights.push(`[${alert.severity.toUpperCase()}] ${alert.title}`);
        }

        if (alerts.length === 0) {
          insights.push('No significant market changes detected since last scan.');
        }
      } catch (err) {
        logger.error('Market Watch: Change detection failed', {
          error: err instanceof Error ? err.message : 'Unknown',
          watchId: watch.id,
        });
        insights.push('Change detection encountered an error — see report for latest data.');
      }
    } else {
      insights.push('Initial market scan completed. Future scans will detect changes.');
    }

    // 4. Add score insight
    if (parsed.overallScore != null) {
      insights.push(`Current validation score: ${parsed.overallScore}/10 (${parsed.overallLabel})`);
    }

    logger.info('Market Watch: Validation run complete', {
      watchId: watch.id,
      newReportId,
      alertsGenerated: insights.length,
    });

    return {
      status: 'success',
      summary: `Market Watch scan completed for "${watch.ideaDescription.substring(0, 60)}". Score: ${parsed.overallScore}/10.`,
      insights,
      tasksCreated: 0,
      tokensUsed: 0,
      costUSD: 0,
    };
  }

  /**
   * MARKET RESEARCHER - Weekly trends and insights
   * Researches market trends, competitor updates, and industry insights
   */
  private static async executeMarketResearcher(agent: BackgroundAgent): Promise<JobResult> {
    logger.info('📊 Market Researcher: Starting analysis', { 
      workspaceId: agent.workspaceId,
      agentId: agent.id 
    });

    // Get workspace projects to understand user's domain
    const projectRepo = AppDataSource.getRepository(Project);
    const projects = await projectRepo.find({
      where: { workspace: { id: agent.workspaceId } },
      relations: ['workspace'],
      take: 5,
    });

    // Use selected projects from config, or all projects
    const selectedProjectIds = agent.config?.scope?.projectIds || [];
    const targetProjects = selectedProjectIds.length > 0
      ? projects.filter(p => selectedProjectIds.includes(p.id))
      : projects;

    const userDomain = targetProjects.length > 0
                       ? targetProjects.map(p => `${p.name}${p.industry ? ` (${p.industry})` : ''}`).join(', ')
                       : 'Product Design and UX Research';

    // Generate comprehensive market research prompt
    const researchPrompt = `You are an expert market researcher specializing in product design and user experience.

**Research Focus**: ${userDomain}

Analyze the current market landscape and provide actionable insights in the following areas:

1. **Emerging Trends** (2-3 key trends)
   - What are the latest UX/product design trends in ${userDomain}?
   - What technologies or methodologies are gaining traction?

2. **Industry Shifts** (1-2 major shifts)
   - What changes are happening in user behavior?
   - What new standards or expectations are emerging?

3. **Best Practices** (2-3 recommendations)
   - What are industry leaders doing differently?
   - What proven strategies should teams adopt?

4. **Opportunities** (1-2 strategic opportunities)
   - What untapped areas should teams explore?
   - What competitive advantages can be gained?

Format each insight as a clear, actionable bullet point. Use emojis for visual organization.`;

    // ✅ UnifiedAIService - DeepSeek for research insights
    const aiResp = await UnifiedAIService.complete({
      taskTitle: 'Market research insights',
      taskDescription: 'Analyze market trends',
      workspaceId: agent.workspaceId,
      systemPrompt: 'You are a senior market research analyst with 15+ years of experience in UX/product strategy. Provide data-backed, actionable insights.',
      userPrompt: researchPrompt,
      priority: 'cost',
      temperature: 0.8,
      maxTokens: 1200,
    });

    const tokensUsed = aiResp.inputTokens + aiResp.outputTokens;
    const promptTokens = aiResp.inputTokens || 0;
    const completionTokens = aiResp.outputTokens || 0;

    // Parse insights with better filtering
    const insights = aiResp.content
      .split('\n')
      .map((line: string) => line.trim()) // Trim early
      .filter((line: string) => {
        // Filter out empty lines and headers
        if (!line || line.length < 15) return false;
        // Filter out pure headers (e.g., "1. Feature Launches")
        if (/^\d+\.\s*\*\*[^*]+\*\*\s*$/.test(line)) return false;
        // Only keep lines with actual content (bullet points or numbered)
        return line.startsWith('-') || 
               line.startsWith('•') || 
               line.startsWith('*') ||
               /^\d+\./.test(line);
      })
      .map((line: string) => {
        // Remove bullet points, numbering, and leading whitespace
        let cleaned = line.replace(/^[-•*]\s*/, '').replace(/^\d+\.\s*/, '').trim();
        // Remove bold markdown titles (e.g., "**Title**: content" → "content")
        cleaned = cleaned.replace(/^\*\*[^*]+\*\*:\s*/g, '').replace(/\*\*/g, '');
        return cleaned;
      })
      .filter((line: string) => line.length > 15) // Final check: ensure meaningful content
      .slice(0, 8);

    logger.info('✅ Market Researcher: Analysis complete', {
      insightsGenerated: insights.length,
      tokensUsed,
      promptTokens,
      completionTokens,
    });

    return {
      status: 'success',
      summary: `Market research completed for ${userDomain}. ${insights.length} actionable insights discovered.`,
      insights,
      tasksCreated: 0,
      tokensUsed,
      promptTokens,
      completionTokens,
      costUSD: 0, // Will be calculated by CostTrackingService
    };
  }

  /**
   * COMPETITOR ANALYZER - Track competitor activities
   * Tracks competitors, identifies new features, and analyzes strategies
   */
  private static async executeCompetitorAnalyzer(agent: BackgroundAgent): Promise<JobResult> {
    logger.info('🔍 Competitor Analyzer: Starting analysis', { 
      workspaceId: agent.workspaceId,
      agentId: agent.id 
    });

    // Get user's industry/competitors from config or projects
    const projectRepo = AppDataSource.getRepository(Project);
    const projects = await projectRepo.find({
      where: { workspace: { id: agent.workspaceId } },
      relations: ['workspace'],
      take: 3,
    });

    // Use selected projects from config, or all projects
    const selectedProjectIds = agent.config?.scope?.projectIds || [];
    const targetProjects = selectedProjectIds.length > 0
      ? projects.filter(p => selectedProjectIds.includes(p.id))
      : projects;

    // Extract competitors from projects' competitorsAndReferences
    const projectCompetitors = targetProjects
      .filter(p => p.competitorsAndReferences?.competitors)
      .flatMap(p => p.competitorsAndReferences!.competitors || []);
    
    const competitors = projectCompetitors.length > 0 ? projectCompetitors : [];
    
    // Get industry from projects
    const projectIndustries = targetProjects
      .filter(p => p.industry)
      .map(p => p.industry!);
    
    const industry = projectIndustries.length > 0
                    ? projectIndustries[0] 
                    : targetProjects.map(p => p.name).join(', ') || 
                      'SaaS and Product Design';

    const analysisPrompt = `You are a competitive intelligence analyst specializing in product strategy.

**Industry**: ${industry}
**Competitors to Track**: ${competitors.length > 0 ? competitors.join(', ') : 'Industry leaders'}

Provide a competitive analysis with 6-8 key insights. Each insight should be:
- A complete, standalone observation (not split into multiple lines)
- Specific and actionable
- Include competitor name and details in one sentence

Format each insight as:
- [Competitor Name]: [Complete insight with details in one clear sentence]

Example format:
- TripIt: Launched AI-powered personalized itinerary generation based on user preferences and past behavior
- Kayak: Introduced real-time price tracking with push notifications for flight deals

Focus on:
1. Recent feature launches and UX innovations
2. Strategic positioning changes
3. Notable user experience improvements
4. Opportunities for differentiation

Keep each insight concise (1-2 sentences max) but complete.`;

    // ✅ UnifiedAIService - DeepSeek for competitive analysis
    const aiResp = await UnifiedAIService.complete({
      taskTitle: 'Competitive analysis',
      taskDescription: 'Analyze competitor strategies',
      workspaceId: agent.workspaceId,
      systemPrompt: 'You are a competitive intelligence expert with deep knowledge of product strategy, UX design, and market positioning.',
      userPrompt: analysisPrompt,
      priority: 'cost',
      temperature: 0.7,
      maxTokens: 1200,
    });

    const tokensUsed = aiResp.inputTokens + aiResp.outputTokens;

    // Parse insights - each line should be a complete insight
    const insights = aiResp.content
      .split('\n')
      .map((line: string) => line.trim())
      .filter((line: string) => {
        // Keep only lines that start with bullet points and are complete insights
        if (!line || line.length < 30) return false; // Increased minimum length for complete insights
        // Skip section headers
        if (/^\d+\.\s*[A-Z][^:]*:?\s*$/.test(line)) return false;
        if (/^\*\*[^*]+\*\*\s*$/.test(line)) return false;
        // Must start with bullet point
        return line.startsWith('-') || line.startsWith('•') || line.startsWith('*');
      })
      .map((line: string) => {
        // Clean up formatting but keep the complete insight
        let cleaned = line.replace(/^[-•*]\s*/, '').trim();
        cleaned = cleaned.replace(/\*\*/g, ''); // Remove bold markdown
        return cleaned;
      })
      .filter((line: string) => {
        // Final validation: must contain both competitor name and colon
        return line.includes(':') && line.length > 30;
      })
      .slice(0, 8);

    const promptTokens = aiResp.inputTokens || 0;
    const completionTokens = aiResp.outputTokens || 0;

    logger.info('✅ Competitor Analyzer: Analysis complete', {
      insightsGenerated: insights.length,
      tokensUsed,
      promptTokens,
      completionTokens,
    });

    return {
      status: 'success',
      summary: `Competitor analysis completed for ${industry}. ${insights.length} strategic insights identified.`,
      insights,
      tasksCreated: 0,
      tokensUsed,
      promptTokens,
      completionTokens,
      costUSD: 0, // Will be calculated by CostTrackingService
    };
  }

  /**
   * TREND DETECTOR - Monthly trend analysis
   * Identifies emerging UX/product trends and strategic opportunities
   */
  private static async executeTrendDetector(agent: BackgroundAgent): Promise<JobResult> {
    logger.info('🔮 Trend Detector: Starting analysis', { 
      workspaceId: agent.workspaceId,
      agentId: agent.id 
    });

    // Get user's domain from projects
    const projectRepo = AppDataSource.getRepository(Project);
    const projects = await projectRepo.find({
      where: { workspace: { id: agent.workspaceId } },
      relations: ['workspace'],
      take: 5,
    });

    // Use selected projects from config, or all projects
    const selectedProjectIds = agent.config?.scope?.projectIds || [];
    const targetProjects = selectedProjectIds.length > 0
      ? projects.filter(p => selectedProjectIds.includes(p.id))
      : projects;

    // Get focus area from projects' goals or industry
    const projectGoals = targetProjects
      .filter(p => p.goals?.primary)
      .map(p => p.goals!.primary);
    
    const focusArea = projectGoals.length > 0
                     ? projectGoals.join(', ')
                     : targetProjects.map(p => `${p.name}${p.industry ? ` (${p.industry})` : ''}`).join(', ') || 
                       'Product Design, UX Research, and User Experience';

    const trendPrompt = `You are a trend forecasting expert specializing in product design and user experience.

**Focus Area**: ${focusArea}

Identify and analyze emerging trends with strategic implications:

1. **Emerging Technologies** (2-3 technologies)
   - What new technologies are impacting UX/product design?
   - How are AI, AR/VR, or other tech shaping user expectations?

2. **Design Patterns** (2-3 patterns)
   - What new interaction patterns or UI paradigms are emerging?
   - What accessibility or inclusive design trends are gaining momentum?

3. **User Behavior Shifts** (1-2 behavioral changes)
   - How are user expectations evolving?
   - What generational or cultural shifts affect product design?

4. **Strategic Opportunities** (2-3 opportunities)
   - What early-stage trends should teams invest in now?
   - Where are the biggest opportunities for innovation?

5. **Predictions** (1-2 bold predictions)
   - What will be critical in the next 6-12 months?
   - What trends are overhyped vs. genuinely transformative?

Format as actionable bullet points with emojis. Be forward-thinking and strategic.`;

    // ✅ UnifiedAIService - DeepSeek for trend analysis
    const aiResp = await UnifiedAIService.complete({
      taskTitle: 'UX trend analysis',
      taskDescription: 'Analyze emerging UX trends',
      workspaceId: agent.workspaceId,
      systemPrompt: 'You are a senior trend analyst and futurist with expertise in product design, user experience, and emerging technologies. Provide forward-thinking, strategic insights.',
      userPrompt: trendPrompt,
      priority: 'cost',
      temperature: 0.9,
    });

    const tokensUsed = aiResp.inputTokens + aiResp.outputTokens;

    // Parse insights with better filtering
    const insights = aiResp.content
      .split('\n')
      .map((line: string) => line.trim()) // Trim early
      .filter((line: string) => {
        // Filter out empty lines and headers
        if (!line || line.length < 15) return false;
        // Filter out pure headers (e.g., "1. Feature Launches")
        if (/^\d+\.\s*\*\*[^*]+\*\*\s*$/.test(line)) return false;
        // Only keep lines with actual content (bullet points or numbered)
        return line.startsWith('-') || 
               line.startsWith('•') || 
               line.startsWith('*') ||
               /^\d+\./.test(line);
      })
      .map((line: string) => {
        // Remove bullet points, numbering, and leading whitespace
        let cleaned = line.replace(/^[-•*]\s*/, '').replace(/^\d+\.\s*/, '').trim();
        // Remove bold markdown titles (e.g., "**Title**: content" → "content")
        cleaned = cleaned.replace(/^\*\*[^*]+\*\*:\s*/g, '').replace(/\*\*/g, '');
        return cleaned;
      })
      .filter((line: string) => line.length > 15) // Final check: ensure meaningful content
      .slice(0, 10);

    const promptTokens = aiResp.inputTokens || 0;
    const completionTokens = aiResp.outputTokens || 0;

    logger.info('✅ Trend Detector: Analysis complete', {
      insightsGenerated: insights.length,
      tokensUsed,
      promptTokens,
      completionTokens,
    });

    return {
      status: 'success',
      summary: `Trend analysis completed for ${focusArea}. ${insights.length} emerging trends and opportunities identified.`,
      insights,
      tasksCreated: 0,
      tokensUsed,
      promptTokens,
      completionTokens,
      costUSD: 0, // Will be calculated by CostTrackingService
    };
  }

  /**
   * Get all agents for a workspace
   */
  static async getWorkspaceAgents(workspaceId: string): Promise<BackgroundAgent[]> {
    const agentRepo = AppDataSource.getRepository(BackgroundAgent);
    return agentRepo.find({ where: { workspaceId } });
  }

  /**
   * Delete an agent
   */
  static async deleteAgent(agentId: string): Promise<void> {
    const agentRepo = AppDataSource.getRepository(BackgroundAgent);
    
    // Remove from queue first
    const job = await backgroundAgentQueue.getRepeatableJobs();
    const jobToRemove = job.find(j => j.id === `agent-${agentId}`);
    if (jobToRemove) {
      await backgroundAgentQueue.removeRepeatableByKey(jobToRemove.key);
    }

    await agentRepo.delete(agentId);
    logger.info('Agent deleted', { agentId });
  }
}

