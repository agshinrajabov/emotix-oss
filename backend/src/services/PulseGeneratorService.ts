/**
 * PulseGeneratorService
 * 
 * Core service for generating Weekly Project Pulses.
 * Analyzes project health, gathers external data, generates AI insights,
 * and suggests next tasks.
 * 
 * Credit Model (Hybrid):
 * - Pulse generation itself is FREE (platform absorbs cost)
 * - Suggested task execution uses CREDITS (when user approves)
 */

import { AppDataSource } from '../config/database';
import { logger } from '../config/logger';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { Deliverable } from '../models/Deliverable';
import { User } from '../models/User';
import {
  ProjectPulse,
  PulseInsight,
  PulseSuggestedTask,
  PulseMetrics,
  PulseHealthTrend,
} from '../models/ProjectPulse';
import { Integration } from '../models/Integration';
import { IntegrationService } from './IntegrationService';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { emailService } from './EmailService';
import { CreditService } from './CreditService';
import { WorkflowExecutionService } from './WorkflowExecutionService';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { v4 as uuidv4 } from 'uuid';

/**
 * Context gathered for pulse generation
 */
interface PulseGenerationContext {
  project: Project;
  recentTasks: Task[];
  recentDeliverables: Deliverable[];
  previousPulse?: ProjectPulse;
  ga4Metrics?: PulseMetrics['traffic'];
}

/**
 * AI prompt for pulse generation
 */
const PULSE_GENERATOR_PROMPT = `You are an AI Project Health Analyst. Analyze the following project data and generate a weekly health report.

RULES:
1. Be specific and actionable in your insights
2. Prioritize insights that impact project success
3. Suggest tasks that move the project forward
4. Consider the project's category and goals
5. If GA4 metrics are available, incorporate traffic analysis
6. Keep responses concise but valuable

INSIGHT TYPES:
- positive: Good progress, achievements, wins
- warning: Issues that need attention, risks
- opportunity: Growth opportunities, improvements
- neutral: General observations

TASK TOOLS (for suggested tasks):
- create_market_research: Deep market analysis
- create_competitor_analysis: Competitor tracking
- create_ui_design: Design mockups
- create_landing_page: Landing page content
- create_pitch_deck: Investor presentations
- create_document: General documents

RESPOND IN JSON FORMAT:
{
  "healthScore": 75,
  "healthTrend": "improving|stable|declining",
  "insights": [
    {
      "type": "positive|warning|opportunity|neutral",
      "title": "Brief title",
      "description": "Detailed explanation",
      "source": "internal|competitor|market|analytics",
      "priority": 1-5
    }
  ],
  "suggestedTasks": [
    {
      "title": "Task title",
      "description": "What should be done",
      "assignToRole": "Product Manager|UX Designer|...",
      "tool": "create_market_research|...",
      "priority": "high|medium|low",
      "estimatedCredits": 50
    }
  ],
  "summary": "One paragraph summary of project health"
}`;

export class PulseGeneratorService {
  private pulseRepo = AppDataSource.getRepository(ProjectPulse);
  private projectRepo = AppDataSource.getRepository(Project);
  private taskRepo = AppDataSource.getRepository(Task);
  private deliverableRepo = AppDataSource.getRepository(Deliverable);
  private integrationRepo = AppDataSource.getRepository(Integration);

  /**
   * Generate a weekly pulse for a project
   */
  async generateWeeklyPulse(
    projectId: string,
    agentId?: string
  ): Promise<ProjectPulse> {
    const startTime = Date.now();
    logger.info('🔄 Starting pulse generation', { projectId });

    try {
      // 1. Gather context
      const context = await this.gatherContext(projectId);

      // 2. Get current week info
      const { weekNumber, year } = this.getCurrentWeek();

      // 3. Check if pulse already exists for this week
      const existingPulse = await this.pulseRepo.findOne({
        where: { projectId, weekNumber, year },
      });

      if (existingPulse) {
        logger.info('Pulse already exists for this week', {
          projectId,
          weekNumber,
          year,
        });
        return existingPulse;
      }

      // 4. Gather external data (GA4 if available)
      const metrics = await this.gatherExternalData(context);

      // 5. Generate AI insights
      const aiResult = await this.generateAIInsights(context, metrics);

      // 6. Create and save pulse
      const pulse = this.pulseRepo.create({
        projectId,
        weekNumber,
        year,
        healthScore: aiResult.healthScore,
        healthTrend: aiResult.healthTrend,
        insights: aiResult.insights.map((insight) => ({
          id: uuidv4(),
          ...insight,
          createdAt: new Date().toISOString(),
        })),
        suggestedTasks: aiResult.suggestedTasks.map((task) => ({
          id: uuidv4(),
          ...task,
          status: 'pending' as const,
        })),
        metrics: metrics || null,
        generationMeta: {
          tokensUsed: aiResult.tokensUsed,
          modelUsed: aiResult.modelUsed,
          durationMs: Date.now() - startTime,
          agentId,
        },
      });

      await this.pulseRepo.save(pulse);

      // Notify connected clients via WebSocket
      if (context.project.workspace?.id) {
        emitToWorkspace(context.project.workspace.id, 'pulse:generated', {
          projectId,
          pulseId: pulse.id,
          healthScore: pulse.healthScore,
        });
      }

      logger.info('✅ Pulse generated successfully', {
        projectId,
        pulseId: pulse.id,
        healthScore: pulse.healthScore,
        insightCount: pulse.insights.length,
        taskCount: pulse.suggestedTasks.length,
        durationMs: Date.now() - startTime,
      });

      // Send pulse digest email to project owner (async, non-blocking)
      this.sendPulseEmail(pulse, context.project).catch(err => {
        logger.error('Failed to send pulse email (non-blocking)', {
          pulseId: pulse.id,
          error: err instanceof Error ? err.message : 'Unknown',
        });
      });

      return pulse;
    } catch (error) {
      logger.error('Failed to generate pulse', {
        projectId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Gather all context needed for pulse generation
   */
  private async gatherContext(projectId: string): Promise<PulseGenerationContext> {
    // Get project
    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: ['workspace'],
    });

    if (!project) {
      throw new Error(`Project not found: ${projectId}`);
    }

    // Get recent tasks (last 2 weeks)
    const twoWeeksAgo = new Date();
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);

    const recentTasks = await this.taskRepo
      .createQueryBuilder('task')
      .where('task.projectId = :projectId', { projectId })
      .andWhere('task.createdAt >= :since', { since: twoWeeksAgo })
      .orderBy('task.createdAt', 'DESC')
      .limit(20)
      .getMany();

    // Get recent deliverables (via task relation since deliverables don't have direct projectId)
    const recentDeliverables = await this.deliverableRepo
      .createQueryBuilder('deliverable')
      .innerJoin('deliverable.task', 'task')
      .where('task.projectId = :projectId', { projectId })
      .andWhere('deliverable.createdAt >= :since', { since: twoWeeksAgo })
      .orderBy('deliverable.createdAt', 'DESC')
      .limit(10)
      .getMany();

    // Get previous pulse for trend comparison (handles year boundary)
    const { weekNumber, year } = this.getCurrentWeek();
    let prevWeek = weekNumber - 1;
    let prevYear = year;
    if (prevWeek <= 0) {
      prevYear = year - 1;
      prevWeek = 52; // last week of previous year (safe: if 53 existed, 52 still valid)
    }
    const previousPulse = await this.pulseRepo.findOne({
      where: {
        projectId,
        year: prevYear,
        weekNumber: prevWeek,
      },
    });

    return {
      project,
      recentTasks,
      recentDeliverables,
      previousPulse: previousPulse || undefined,
    };
  }

  /**
   * Gather external data from integrations (GA4, etc.)
   */
  private async gatherExternalData(
    context: PulseGenerationContext
  ): Promise<PulseMetrics | null> {
    try {
      // Check for GA4 integration (workspace relation loaded in gatherContext)
      const workspaceId = context.project.workspace?.id;
      if (!workspaceId) {
        return null;
      }

      const ga4Integration = await this.integrationRepo.findOne({
        where: {
          workspaceId,
          type: 'google_analytics',
          status: 'connected',
        },
      });

      if (!ga4Integration) {
        return null;
      }

      const trafficData = await IntegrationService.getTrafficOverview(
        ga4Integration,
        '7d'
      );

      // Compare against previous pulse's stored traffic (accurate week-over-week)
      const prevUsers = context.previousPulse?.metrics?.traffic?.totalUsers;
      const changeFromLastWeek =
        prevUsers && prevUsers > 0
          ? Math.round(
              ((trafficData.summary.totalUsers - prevUsers) / prevUsers) * 100
            )
          : 0;

      return {
        traffic: {
          ...trafficData.summary,
          changeFromLastWeek,
        },
      };
    } catch (error) {
      logger.warn('Failed to gather GA4 data', {
        projectId: context.project.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      return null;
    }
  }

  /**
   * Generate AI insights and suggestions
   */
  private async generateAIInsights(
    context: PulseGenerationContext,
    metrics: PulseMetrics | null
  ): Promise<{
    healthScore: number;
    healthTrend: PulseHealthTrend;
    insights: Omit<PulseInsight, 'id' | 'createdAt'>[];
    suggestedTasks: Omit<PulseSuggestedTask, 'id' | 'status'>[];
    tokensUsed: number;
    modelUsed: string;
  }> {
    const contextPrompt = this.buildContextPrompt(context, metrics);

    // Use static complete method from UnifiedAIService
    const response = await UnifiedAIService.complete({
      taskTitle: 'Weekly Pulse Generation',
      taskDescription: 'Generate weekly health report for project',
      workspaceId: context.project.workspace?.id,
      systemPrompt: PULSE_GENERATOR_PROMPT,
      userPrompt: contextPrompt,
      priority: 'cost',
      temperature: 0.7,
      jsonMode: true,
      forceModel: 'gemini-flash',
    });

    const content = response.content || '{}';
    const parsed = this.parseAIResponse(content);

    return {
      ...parsed,
      tokensUsed: response.inputTokens + response.outputTokens,
      modelUsed: response.model,
    };
  }

  /**
   * Build the context prompt for AI
   */
  private buildContextPrompt(
    context: PulseGenerationContext,
    metrics: PulseMetrics | null
  ): string {
    const { project, recentTasks, recentDeliverables, previousPulse } = context;

    const parts = [
      `## Project Information`,
      `Name: ${project.name}`,
      `Category: ${project.projectCategory || 'General'}`,
      `Description: ${project.description || 'No description'}`,
      `Created: ${project.createdAt}`,
      '',
      `## Recent Activity (Last 2 Weeks)`,
      '',
      `### Tasks (${recentTasks.length})`,
      ...recentTasks.slice(0, 10).map(
        (t) => `- [${t.status}] ${t.title}`
      ),
      '',
      `### Deliverables Created (${recentDeliverables.length})`,
      ...recentDeliverables.slice(0, 5).map(
        (d) => `- ${d.type}: ${d.title}`
      ),
    ];

    if (previousPulse) {
      parts.push(
        '',
        `## Previous Week's Health`,
        `Score: ${previousPulse.healthScore}/100`,
        `Trend: ${previousPulse.healthTrend}`,
        `Key Insights: ${previousPulse.insights.slice(0, 2).map((i) => i.title).join(', ')}`
      );
    }

    if (metrics?.traffic) {
      parts.push(
        '',
        `## Traffic Analytics (GA4)`,
        `Total Users: ${metrics.traffic.totalUsers}`,
        `Total Sessions: ${metrics.traffic.totalSessions}`,
        `Pageviews: ${metrics.traffic.totalPageviews}`,
        `Bounce Rate: ${metrics.traffic.bounceRate}%`,
        `Change from Last Week: ${metrics.traffic.changeFromLastWeek}%`
      );
    }

    parts.push(
      '',
      `## Your Task`,
      `Generate a comprehensive weekly health pulse for this project.`,
      `Include 3-5 insights and 2-3 suggested next tasks.`
    );

    return parts.join('\n');
  }

  /**
   * Parse and validate AI response
   */
  private parseAIResponse(content: string): {
    healthScore: number;
    healthTrend: PulseHealthTrend;
    insights: Omit<PulseInsight, 'id' | 'createdAt'>[];
    suggestedTasks: Omit<PulseSuggestedTask, 'id' | 'status'>[];
  } {
    try {
      // Try to extract JSON from the response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in AI response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      return {
        healthScore: Math.min(100, Math.max(0, parsed.healthScore || 50)),
        healthTrend: (['improving', 'stable', 'declining'].includes(parsed.healthTrend)
          ? parsed.healthTrend
          : 'stable') as PulseHealthTrend,
        insights: (parsed.insights || []).map((i: any) => ({
          type: i.type || 'neutral',
          title: i.title || 'Insight',
          description: i.description || '',
          source: i.source || 'internal',
          priority: Math.min(5, Math.max(1, i.priority || 3)),
        })),
        suggestedTasks: (parsed.suggestedTasks || []).map((t: any) => ({
          title: t.title || 'Task',
          description: t.description || '',
          assignToRole: t.assignToRole || 'Product Manager',
          tool: t.tool || 'create_document',
          priority: t.priority || 'medium',
          estimatedCredits: t.estimatedCredits || 50,
        })),
      };
    } catch (error) {
      logger.error('Failed to parse AI response for pulse', { error });
      
      // Return default values
      return {
        healthScore: 50,
        healthTrend: 'stable',
        insights: [
          {
            type: 'neutral',
            title: 'Weekly Check-in',
            description: 'Unable to generate detailed insights this week. Please check project status manually.',
            source: 'internal',
            priority: 3,
          },
        ],
        suggestedTasks: [],
      };
    }
  }

  /**
   * Get current ISO 8601 week number and year.
   * Note: ISO week year may differ from calendar year
   * (e.g. Dec 30 can be week 1 of the next year).
   */
  private getCurrentWeek(): { weekNumber: number; year: number } {
    const now = new Date();
    const target = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    target.setUTCDate(target.getUTCDate() + 4 - (target.getUTCDay() || 7));
    const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
    const weekNumber = Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return { weekNumber, year: target.getUTCFullYear() };
  }

  /**
   * Get latest pulse for a project
   */
  async getLatestPulse(projectId: string): Promise<ProjectPulse | null> {
    return this.pulseRepo.findOne({
      where: { projectId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Get pulse history for a project
   */
  async getPulseHistory(
    projectId: string,
    limit: number = 12
  ): Promise<ProjectPulse[]> {
    return this.pulseRepo.find({
      where: { projectId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  /**
   * Approve a suggested task and execute it
   * This is where CREDITS are charged
   */
  async approveSuggestedTask(
    pulseId: string,
    taskId: string,
    userId: string
  ): Promise<{ success: boolean; taskId?: string; error?: string }> {
    return AppDataSource.transaction(async (manager) => {
      const pulseRepo = manager.getRepository(ProjectPulse);

      // Lock the pulse row to prevent concurrent approve/dismiss on same pulse
      const pulse = await pulseRepo.findOne({
        where: { id: pulseId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!pulse) {
        return { success: false, error: 'Pulse not found' };
      }

      const taskIndex = pulse.suggestedTasks.findIndex((t) => t.id === taskId);
      if (taskIndex === -1) {
        return { success: false, error: 'Task not found in pulse' };
      }

      const suggestedTask = pulse.suggestedTasks[taskIndex];

      if (suggestedTask.status !== 'pending') {
        return { success: false, error: 'Task already processed' };
      }

      // Hold credits before starting workflow
      const project = await manager.getRepository(Project).findOne({
        where: { id: pulse.projectId },
        relations: ['workspace'],
      });

      const holdResult = await CreditService.holdCredits({
        userId,
        amount: suggestedTask.estimatedCredits,
        reason: `Pulse suggested task: ${suggestedTask.title}`,
      });

      if (!holdResult.success) {
        return { success: false, error: holdResult.error || 'Insufficient credits' };
      }

      // Update task status in JSONB
      pulse.suggestedTasks[taskIndex] = {
        ...suggestedTask,
        status: 'approved',
        approvedAt: new Date().toISOString(),
      };
      pulse.tasksApproved += 1;

      await pulseRepo.save(pulse);

      // Start workflow execution (outside transaction to avoid long-held locks)
      try {
        const workflowService = new WorkflowExecutionService();
        const execution = await workflowService.startDynamicWorkflow(
          pulse.projectId,
          userId,
          suggestedTask.title
        );

        // Store reference to the created workflow
        pulse.suggestedTasks[taskIndex].resultTaskId = execution.id;
        await pulseRepo.save(pulse);

        logger.info('Suggested task approved and workflow started', {
          pulseId,
          taskId,
          taskTitle: suggestedTask.title,
          workflowId: execution.id,
          estimatedCredits: suggestedTask.estimatedCredits,
        });

        return { success: true, taskId: suggestedTask.id };
      } catch (workflowError) {
        // Workflow failed — revert approval and release credits
        logger.error('Workflow start failed, reverting approval', {
          pulseId,
          taskId,
          error: workflowError instanceof Error ? workflowError.message : 'Unknown',
        });

        pulse.suggestedTasks[taskIndex] = {
          ...suggestedTask,
          status: 'pending',
        };
        pulse.tasksApproved = Math.max(0, pulse.tasksApproved - 1);
        await pulseRepo.save(pulse);

        // Release held credits
        await CreditService.holdCredits({
          userId,
          amount: -suggestedTask.estimatedCredits,
          reason: `Reverted: ${suggestedTask.title} (workflow failed)`,
        });

        return { success: false, error: 'Failed to start task execution' };
      }
    });
  }

  /**
   * Dismiss a suggested task (with pessimistic lock to prevent race conditions)
   */
  async dismissSuggestedTask(
    pulseId: string,
    taskId: string
  ): Promise<{ success: boolean; error?: string }> {
    return AppDataSource.transaction(async (manager) => {
      const pulseRepo = manager.getRepository(ProjectPulse);

      const pulse = await pulseRepo.findOne({
        where: { id: pulseId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!pulse) {
        return { success: false, error: 'Pulse not found' };
      }

      const taskIndex = pulse.suggestedTasks.findIndex((t) => t.id === taskId);
      if (taskIndex === -1) {
        return { success: false, error: 'Task not found' };
      }

      if (pulse.suggestedTasks[taskIndex].status !== 'pending') {
        return { success: false, error: 'Task already processed' };
      }

      pulse.suggestedTasks[taskIndex].status = 'dismissed';
      pulse.tasksDismissed += 1;

      await pulseRepo.save(pulse);

      return { success: true };
    });
  }

  /**
   * Mark pulse as viewed (only writes once — skips if already viewed)
   */
  async markAsViewed(pulseId: string): Promise<void> {
    await this.pulseRepo.createQueryBuilder()
      .update(ProjectPulse)
      .set({ viewedAt: new Date() })
      .where('id = :id AND "viewedAt" IS NULL', { id: pulseId })
      .execute();
  }

  /**
   * Get total pulse count for a project
   */
  async getPulseCount(projectId: string): Promise<number> {
    return this.pulseRepo.count({ where: { projectId } });
  }

  /**
   * Send pulse digest email to project owner
   */
  private async sendPulseEmail(pulse: ProjectPulse, project: Project): Promise<void> {
    try {
      // Get project owner through workspace
      const userRepo = AppDataSource.getRepository(User);
      const owner = await userRepo.findOne({
        where: { id: project.workspace?.ownerId },
      });

      if (!owner || !owner.email) {
        logger.warn('No owner email found for pulse notification', {
          projectId: project.id,
        });
        return;
      }

      // Skip if email not verified (optional, uncomment if needed)
      // if (!owner.isEmailVerified) return;

      await emailService.sendPulseDigest({
        userEmail: owner.email,
        userName: owner.name || 'there',
        projectName: project.name,
        projectId: project.id,
        weekNumber: pulse.weekNumber,
        healthScore: pulse.healthScore,
        healthTrend: pulse.healthTrend as 'improving' | 'stable' | 'declining',
        insights: pulse.insights.map(i => ({
          type: i.type as 'positive' | 'warning' | 'opportunity' | 'neutral',
          title: i.title,
          description: i.description,
        })),
        suggestedTasks: pulse.suggestedTasks.map(t => ({
          id: t.id,
          title: t.title,
          description: t.description || '',
          estimatedCredits: t.estimatedCredits,
          priority: t.priority as 'high' | 'medium' | 'low',
        })),
      });

      // Update pulse with email sent time
      await this.pulseRepo.update(pulse.id, {
        emailSentAt: new Date(),
      });

      logger.info('Pulse email sent successfully', {
        pulseId: pulse.id,
        email: owner.email,
      });
    } catch (error) {
      logger.error('Failed to send pulse email', {
        pulseId: pulse.id,
        projectId: project.id,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      throw error;
    }
  }
}
