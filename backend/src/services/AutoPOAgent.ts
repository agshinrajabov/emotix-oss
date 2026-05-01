import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { Task } from '../models/Task';
import { Deliverable } from '../models/Deliverable';
import { Agent } from '../models/Agent';
import { AutonomousTask } from '../models/AutonomousTask';
import { AutonomousCycle } from '../models/AutonomousCycle';
import { Workspace } from '../models/Workspace';
import { QualityPredictorService } from './QualityPredictorService';
import { CostTrackingService } from './CostTrackingService';
import { CreditService } from './CreditService';
import { QualityConfigService } from './QualityConfigService';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { AutonomousAuditService } from './AutonomousAuditService';

/**
 * ✅ AUTONOMOUS PRODUCT OWNER AGENT
 * The brain of the 24/7 autonomous system
 * - Analyzes project health
 * - Generates improvement tasks
 * - Predicts quality before execution
 * - Learns from results
 */

interface ProjectHealthAnalysis {
  overallScore: number;
  completedTasks: number;
  averageQuality: number;
  gapsIdentified: string[];
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  projectAnalyses: Array<{
    projectId: string;
    projectName: string;
    projectDescription: string;
    taskCount: number;
    quality: number;
    gaps: string[];
  }>;
}

interface TaskSuggestion {
  projectId: string;
  projectName: string;
  title: string;
  description: string;
  type: 'improvement' | 'analysis' | 'exploration' | 'validation';
  priority: number;
  reasoning: string;
  assignToRole: string;
}

export class AutoPOAgent {
  private workspaceId: string;
  private poAgentId: string;
  private workspaceOwnerId: string | null = null; // 💰 For credit deduction

  constructor(workspaceId: string, poAgentId: string) {
    this.workspaceId = workspaceId;
    this.poAgentId = poAgentId;
  }

  /**
   * 🔥 MAIN AUTONOMOUS CYCLE
   * This runs every N hours
   */
  async runAutonomousCycle(): Promise<AutonomousCycle> {
    logger.info('🤖 Starting autonomous cycle', {
      workspaceId: this.workspaceId,
      poAgentId: this.poAgentId,
    });

    await AutonomousAuditService.log({
      workspaceId: this.workspaceId,
      event: 'cycle_started',
      message: 'Autonomous cycle initiated',
      data: { poAgentId: this.poAgentId }
    });

    const cycleRepo = AppDataSource.getRepository(AutonomousCycle);
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    // Get previous cycle number
    const previousCycles = await cycleRepo.find({
      where: { workspaceId: this.workspaceId },
      order: { cycleNumber: 'DESC' },
      take: 1,
    });

    const cycleNumber = previousCycles.length > 0 ? previousCycles[0].cycleNumber + 1 : 1;

    // Get workspace config
    const workspace = await workspaceRepo.findOne({
      where: { id: this.workspaceId },
    });

    if (!workspace || !workspace.autonomousConfig) {
      throw new Error('Workspace autonomous config not found');
    }

    // 💰 Store owner ID for credit deduction
    this.workspaceOwnerId = workspace.ownerId;

    const config = workspace.autonomousConfig;
    const defaultQualityThreshold = config.qualityThreshold || 70;
    const maxTasksPerDay = config.safetyLimits.maxTasksPerDay || 20;

    // Get task-type-specific thresholds via QualityConfigService facade
    const taskTypeThresholds = await QualityConfigService.getAllThresholds();

    // Create cycle record
    const cycle = cycleRepo.create({
      workspaceId: this.workspaceId,
      poAgentId: this.poAgentId,
      cycleNumber,
      healthAnalysis: {} as any, // Will fill later
      startedAt: new Date(),
      status: 'running',
      budgetRemaining: config.safetyLimits.maxCostPerDay || 10,
    });

    await cycleRepo.save(cycle);

    try {
      // Step 1: Analyze project health
      logger.info('📊 Step 1: Analyzing project health');
      const healthAnalysis = await this.analyzeProjectHealth();
      cycle.healthAnalysis = healthAnalysis;
      await cycleRepo.save(cycle);

      await AutonomousAuditService.logAnalysis(this.workspaceId, cycle.id, healthAnalysis);

      // Step 2: Generate task suggestions
      logger.info('💡 Step 2: Generating task suggestions');
      const suggestions = await this.generateTaskSuggestions(healthAnalysis);
      cycle.tasksGenerated = suggestions.length;

      // Step 3: Predict quality & auto-approve
      logger.info('🔮 Step 3: Predicting quality for each task');
      const autonomousTaskRepo = AppDataSource.getRepository(AutonomousTask);
      
      let tasksAutoApproved = 0;
      let tasksAutoRejected = 0;

      for (const suggestion of suggestions) {
        // Stop if we've hit daily limit
        if (tasksAutoApproved >= maxTasksPerDay) {
          logger.warn('⚠️ Daily task limit reached', { limit: maxTasksPerDay });
          break;
        }

        // Find suitable agent
        const assignedAgent = await this.findSuitableAgent(suggestion.assignToRole);
        
        if (!assignedAgent) {
          logger.warn('⚠️ No suitable agent found', { role: suggestion.assignToRole });
          continue;
        }

        // ✅ AI-POWERED: Detect required tool using intelligent LLM-based selection
        const requiredTool = await this.detectRequiredTool(suggestion.title, suggestion.description, suggestion.assignToRole);

        // 🎯 Get task-type-specific quality threshold
        const taskTypeKey = this.mapToolToThresholdKey(requiredTool || '', suggestion.type);
        const qualityThreshold = (taskTypeThresholds as any)[taskTypeKey] ?? taskTypeThresholds.default ?? defaultQualityThreshold;

        // Predict quality
        const prediction = await QualityPredictorService.predictTaskQuality(
          suggestion.title,
          suggestion.description,
          assignedAgent.id,
          this.workspaceId,
          qualityThreshold
        );

        // Create autonomous task
        const autonomousTask = autonomousTaskRepo.create({
          workspaceId: this.workspaceId,
          projectId: suggestion.projectId, // ✅ PROJECT-SPECIFIC!
          poAgentId: this.poAgentId,
          assignedToId: assignedAgent.id,
          title: suggestion.title,
          description: suggestion.description,
          type: suggestion.type,
          priority: suggestion.priority,
          reasoning: suggestion.reasoning,
          requiredTool: requiredTool || undefined, // ✅ FORCE SPECIFIC TOOL USAGE
          predictedQuality: prediction,
          status: prediction.shouldAutoRun ? 'approved' : 'rejected',
          autoApproved: prediction.shouldAutoRun,
          autoRejectionReason: prediction.shouldAutoRun
            ? undefined
            : `Predicted quality (${prediction.score}) below threshold (${qualityThreshold}) for ${taskTypeKey} task`,
        });

        await autonomousTaskRepo.save(autonomousTask);

        if (prediction.shouldAutoRun) {
          tasksAutoApproved++;
          logger.info('✅ Task auto-approved', {
            title: suggestion.title,
            predictedQuality: prediction.score,
          });
        } else {
          tasksAutoRejected++;
          logger.info('❌ Task auto-rejected', {
            title: suggestion.title,
            predictedQuality: prediction.score,
            reason: autonomousTask.autoRejectionReason,
          });
        }
      }

      cycle.tasksAutoApproved = tasksAutoApproved;
      cycle.tasksAutoRejected = tasksAutoRejected;

      // Step 4: Execute approved tasks (will be handled by BackgroundOrchestrator)
      logger.info('🚀 Step 4: Approved tasks ready for execution', {
        approved: tasksAutoApproved,
      });

      await AutonomousAuditService.success({
        workspaceId: this.workspaceId,
        cycleId: cycle.id,
        event: 'task_selection_completed',
        message: `Task selection finished: ${tasksAutoApproved} approved, ${tasksAutoRejected} rejected`,
        data: { approved: tasksAutoApproved, rejected: tasksAutoRejected }
      });

      // Complete cycle
      cycle.completedAt = new Date();
      cycle.duration = Math.floor((cycle.completedAt.getTime() - cycle.startedAt.getTime()) / 1000);
      cycle.status = 'completed';
      await cycleRepo.save(cycle);

      logger.info('✅ Autonomous cycle completed', {
        cycleNumber,
        tasksGenerated: suggestions.length,
        tasksApproved: tasksAutoApproved,
        tasksRejected: tasksAutoRejected,
      });

      return cycle;
    } catch (error) {
      logger.error('❌ Autonomous cycle failed', {
        error: error instanceof Error ? error.message : 'Unknown',
      });

      cycle.status = 'failed';
      cycle.completedAt = new Date();
      await cycleRepo.save(cycle);

      throw error;
    }
  }

  /**
   * 🎯 Map tool name or task type to quality threshold key
   * Used for task-type-specific quality thresholds
   */
  private mapToolToThresholdKey(toolName: string, taskType: string): string {
    // Tool name to threshold key mapping
    const toolMapping: Record<string, string> = {
      'conduct_ai_interview': 'interview',
      'create_ai_survey': 'survey',
      'analyze_competitors': 'competitorAnalysis',
      'smart_competitor_research': 'competitorAnalysis',
      'create_journey_map': 'journeyMap',
      'create_persona': 'persona',
      'create_heuristic_evaluation': 'heuristicEvaluation',
      'create_wireframe': 'wireframe',
      'create_ui_design': 'uiDesign',
      'create_information_architecture': 'informationArchitecture',
      'create_mind_map': 'mindMap',
      'create_flowchart': 'flowchart',
    };

    // Check tool mapping first
    if (toolName && toolMapping[toolName]) {
      return toolMapping[toolName];
    }

    // Fall back to task type
    const typeMapping: Record<string, string> = {
      'analysis': 'analysis',
      'exploration': 'exploration',
      'validation': 'validation',
      'improvement': 'analysis', // Improvements default to analysis threshold
    };

    return typeMapping[taskType] || 'default';
  }

  /**
   * 🤖 AI-POWERED TOOL DETECTION
   * Uses LLM to intelligently select the best tool based on task context
   * More accurate and flexible than hardcoded keyword matching
   */
  private async detectRequiredTool(title: string, description: string, agentRole?: string): Promise<string | null> {
    try {
      // 🎯 Available professional UX tools
      const availableTools = [
        {
          name: 'conduct_ai_interview',
          description: 'Conduct user interviews to gather qualitative insights',
          useCases: ['user research', 'customer feedback', 'usability testing', 'talking to users'],
        },
        {
          name: 'create_ai_survey',
          description: 'Create and conduct surveys for quantitative data collection',
          useCases: ['questionnaire', 'survey research', 'data collection', 'user feedback at scale'],
        },
        {
          name: 'create_ui_design',
          description: 'Create HIGH-FIDELITY, production-ready UI designs with full visual polish: colors, typography, shadows, gradients, modern aesthetics. Shows how the interface will ACTUALLY look. DEFAULT choice for design tasks unless wireframe is explicitly requested.',
          useCases: [
            'design [screen/page]', // e.g., "design login screen", "design dashboard"
            'UI design', 'interface design', 'app design', 'mobile design', 'web design',
            'high-fidelity design', 'high fidelity', 'hi-fi', 'polished design', 'visual design',
            'production-ready design', 'final design', 'stakeholder design',
            'login screen design', 'dashboard design', 'homepage design',
            'design system', 'component design', 'Figma-ready design',
            'beautiful design', 'modern design', 'professional design', 'pixel-perfect design',
          ],
        },
        {
          name: 'create_wireframe',
          description: 'Create LOW-FIDELITY wireframes - simple grayscale layout sketches for structural exploration ONLY. NO colors, NO styling, NO visual polish. ONLY use when task EXPLICITLY requests wireframe or low-fidelity.',
          useCases: [
            'wireframe', 'wireframes', 'wireframing', // MUST be explicit
            'low-fidelity', 'lo-fi', 'low fidelity', // MUST be explicit
            'layout sketch', 'structural design', 'structure only',
            'early stage mockup', 'rough sketch', 'conceptual layout',
            'grayscale mockup', 'monochrome design', 'no styling',
          ],
        },
        {
          name: 'create_journey_map',
          description: 'Create customer journey maps to visualize user experiences',
          useCases: ['experience mapping', 'touchpoint analysis', 'customer journey visualization'],
        },
        {
          name: 'create_flowchart',
          description: 'Create user flows and process flowcharts',
          useCases: ['user flow diagrams', 'process flows', 'navigation flows', 'task flows'],
        },
        {
          name: 'analyze_competitors',
          description: 'Analyze competitor products and services',
          useCases: ['competitive research', 'market analysis', 'competitor benchmarking'],
        },
        {
          name: 'create_mind_map',
          description: 'Create mind maps for ideation and concept organization',
          useCases: ['brainstorming', 'idea organization', 'concept mapping', 'feature planning'],
        },
        {
          name: 'visualize_data',
          description: 'Create data visualizations and charts',
          useCases: ['metrics dashboard', 'data analysis', 'KPI visualization', 'analytics'],
        },
      ];

      const prompt = `You are a UX research tool selector. Analyze the task and determine which professional UX tool is MOST APPROPRIATE.

**Task Title:** ${title}
**Task Description:** ${description}
${agentRole ? `**Assigned Agent Role:** ${agentRole}` : ''}

**Available Tools:**
${availableTools.map((t) => `- ${t.name}: ${t.description}\n  Use for: ${t.useCases.join(', ')}`).join('\n')}

**Your Goal:**
Select ONE tool that best fits this task. Consider:
1. Primary deliverable expected from the task
2. Most direct way to accomplish the goal
3. Professional UX research standards

**CRITICAL DESIGN TOOL SELECTION RULES - READ CAREFULLY:**

🎨 **SELECT 'create_ui_design'** (HIGH-FIDELITY, POLISHED) when:
   ✅ Task says "design [screen/page]" (e.g., "design login screen", "design dashboard")
   ✅ Task says "UI design", "interface design", "app design", "mobile design", "web design"
   ✅ Task says "high-fidelity", "polished design", "visual design", "production-ready"
   ✅ Task mentions colors, styling, typography, or visual aesthetics
   ✅ Task is about creating a screen/interface/app WITHOUT explicit "wireframe" keyword
   ✅ DEFAULT choice for ANY design task unless wireframe is explicitly requested

📐 **SELECT 'create_wireframe'** (LOW-FIDELITY, STRUCTURAL) ONLY when:
   ⚠️ Task EXPLICITLY says "wireframe", "wireframes", "wireframing"
   ⚠️ Task EXPLICITLY says "low-fidelity", "lo-fi", "low fidelity"
   ⚠️ Task says "layout sketch", "structural design", "structure only", "no styling"
   ⚠️ Task is for "early stage" exploration WITHOUT visual polish intent

**DECISION FLOWCHART:**
1. Does task EXPLICITLY mention "wireframe" or "low-fidelity"? → create_wireframe
2. Does task say "design [screen]" or "UI design"? → create_ui_design
3. Is task about creating a screen/interface/app? → create_ui_design (DEFAULT)
4. Is task about exploring layout structure? → create_wireframe

**EXAMPLES:**
- "Design login screen" → create_ui_design ✅
- "Create wireframe for login" → create_wireframe ✅
- "UI design for mobile app" → create_ui_design ✅
- "Low-fidelity mockup" → create_wireframe ✅
- "Design dashboard" → create_ui_design ✅
- "Wireframe the homepage" → create_wireframe ✅

**Other Rules:**
- If task explicitly mentions a tool type (e.g., "interview"), choose that tool
- Choose the MOST SPECIFIC tool for the task
- If no specific tool is clearly needed, return null

Respond in JSON format:
{
  "selectedTool": "tool_name" or null,
  "confidence": 0-100,
  "reasoning": "Brief explanation of why this tool was selected"
}`;

      // ✅ Use UnifiedAIService for intelligent tool selection
      const aiResponse = await UnifiedAIService.complete({
        taskTitle: 'Tool selection for task',
        taskDescription: title,
        workspaceId: this.workspaceId,
        systemPrompt: 'You are an expert UX tool selector. Always return valid JSON.',
        userPrompt: prompt,
        priority: 'cost',
        temperature: 0.2,
        jsonMode: true,
      });

      const result = JSON.parse(aiResponse.content || '{}');

      if (result.selectedTool && result.confidence >= 70) {
        logger.info('🤖 AI selected required tool', {
          tool: result.selectedTool,
          confidence: result.confidence,
          reasoning: result.reasoning,
          title,
        });

        await AutonomousAuditService.log({
          workspaceId: this.workspaceId,
          event: 'tool_detected',
          message: `AI detected tool for task: ${result.selectedTool}`,
          data: { tool: result.selectedTool, confidence: result.confidence },
          reasoning: result.reasoning
        });

        return result.selectedTool;
      }

      logger.info('🤖 AI could not confidently select a tool', {
        confidence: result.confidence,
        reasoning: result.reasoning,
        title,
      });
      return null;

    } catch (error) {
      logger.error('❌ AI tool detection failed, falling back to no tool', {
        error: error instanceof Error ? error.message : 'Unknown error',
        title,
      });
      return null; // Graceful fallback
    }
  }

  /**
   * Analyze project health - PER PROJECT
   */
  private async analyzeProjectHealth(): Promise<ProjectHealthAnalysis> {
    const taskRepo = AppDataSource.getRepository(Task);
    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    const projectRepo = AppDataSource.getRepository(require('../models/Project').Project);

    // Get all projects in workspace
    const projects = await projectRepo.find({
      where: { workspace: { id: this.workspaceId } },
      relations: ['workspace'],
    });

    // Analyze each project separately
    const projectAnalyses = [];

    for (const project of projects) {
      // Get completed tasks for this project
      const projectTasks = await taskRepo
        .createQueryBuilder('task')
        .where('task.projectId = :projectId', { projectId: project.id })
        .andWhere('task.status = :status', { status: 'completed' })
        .orderBy('task.completedAt', 'DESC')
        .limit(20)
        .getMany();

      // Get deliverables for this project
      const taskIds = projectTasks.map((t) => t.id);
      const projectDeliverables = taskIds.length > 0
        ? await deliverableRepo
            .createQueryBuilder('deliverable')
            .where('deliverable.taskId IN (:...taskIds)', { taskIds })
            .getMany()
        : [];

      // Calculate quality for this project
      const qualityScores = projectDeliverables
        .filter((d) => d.qualityScore !== null)
        .map((d) => d.qualityScore!);

      const projectQuality =
        qualityScores.length > 0
          ? qualityScores.reduce((sum, score) => sum + score, 0) / qualityScores.length
          : 0;

      // Identify project-specific gaps
      const projectGaps = await this.identifyProjectGaps(project, projectTasks, projectDeliverables);

      projectAnalyses.push({
        projectId: project.id,
        projectName: project.name,
        projectDescription: project.description || '',
        taskCount: projectTasks.length,
        quality: Math.round(projectQuality),
        gaps: projectGaps,
      });
    }

    // Overall workspace analysis
    const allCompletedTasks = await taskRepo
      .createQueryBuilder('task')
      .innerJoin('task.project', 'project')
      .innerJoin('project.workspace', 'workspace')
      .where('workspace.id = :workspaceId', { workspaceId: this.workspaceId })
      .andWhere('task.status = :status', { status: 'completed' })
      .getMany();

    const allTaskIds = allCompletedTasks.map((t) => t.id);
    const allDeliverables = allTaskIds.length > 0
      ? await deliverableRepo
          .createQueryBuilder('deliverable')
          .where('deliverable.taskId IN (:...allTaskIds)', { allTaskIds })
          .getMany()
      : [];

    const allQualityScores = allDeliverables
      .filter((d) => d.qualityScore !== null)
      .map((d) => d.qualityScore!);

    const averageQuality =
      allQualityScores.length > 0
        ? allQualityScores.reduce((sum, score) => sum + score, 0) / allQualityScores.length
        : 0;

    // Use LLM to analyze gaps and opportunities
    const llmAnalysis = await this.llmAnalyzeProject(
      allCompletedTasks,
      allDeliverables,
      averageQuality
    );

    const overallScore = Math.round(
      (averageQuality * 0.6 + (allCompletedTasks.length > 0 ? 80 : 40) * 0.4)
    );

    return {
      overallScore,
      completedTasks: allCompletedTasks.length,
      averageQuality: Math.round(averageQuality),
      gapsIdentified: llmAnalysis.gaps,
      strengths: llmAnalysis.strengths,
      weaknesses: llmAnalysis.weaknesses,
      recommendations: llmAnalysis.recommendations,
      projectAnalyses,
    };
  }

  /**
   * 🧠 DYNAMIC GAP DETECTION via LLM
   * Analyzes project context to determine what deliverables are needed
   * Much smarter than hardcoded lists!
   */
  private async identifyProjectGaps(
    project: any,
    tasks: Task[],
    deliverables: Deliverable[]
  ): Promise<string[]> {
    const gaps: string[] = [];

    // Get existing deliverable types
    const existingTypes = deliverables.map((d) => d.type);
    const existingTitles = deliverables.map((d) => d.title);

    // Build project context for LLM
    const projectContext = {
      name: project.name,
      description: project.description || project.productBrief || 'No description',
      industry: project.productAnalysis?.industry || 'Unknown',
      productType: project.productAnalysis?.productType || 'Unknown',
      category: project.category || 'Unknown',
      existingDeliverables: existingTypes.slice(0, 10),
      existingTitles: existingTitles.slice(0, 10),
      completedTasks: tasks.filter(t => t.status === 'completed').length,
      totalTasks: tasks.length,
    };

    // 🧠 Ask LLM what's missing
    try {
      const prompt = `You are a product strategist analyzing a digital product project.

**Project Context:**
- Name: ${projectContext.name}
- Description: ${projectContext.description}
- Industry: ${projectContext.industry}
- Product Type: ${projectContext.productType}
- Existing Deliverables: ${JSON.stringify(projectContext.existingDeliverables)}
- Completed Tasks: ${projectContext.completedTasks}

**Your Task:**
Based on this project's context, identify what ESSENTIAL deliverables are MISSING.
Consider what a professional product team would need to launch this product successfully.

Only identify gaps that are actually important for THIS specific project.
Do NOT suggest generic deliverables that don't fit the context.

Respond in JSON:
{
  "gaps": ["Gap 1 description", "Gap 2 description"],
  "reasoning": "Brief explanation of why these gaps matter"
}`;

      const aiResponse = await UnifiedAIService.complete({
        taskTitle: 'Dynamic gap detection',
        taskDescription: prompt,
        agentRole: 'product_owner',
        agentSeniority: 'senior',
        workspaceId: this.workspaceId,
        systemPrompt: 'You are a strategic product analyst. Be concise and practical.',
        userPrompt: prompt,
        priority: 'cost',
        temperature: 0.3,
        jsonMode: true,
      });

      const result = JSON.parse(aiResponse.content || '{}');
      
      // Log reasoning to audit trail
      await AutonomousAuditService.log({
        workspaceId: this.workspaceId,
        event: 'dynamic_gap_detection',
        level: 'info',
        message: `AI identified ${result.gaps?.length || 0} gaps for ${project.name}`,
        data: { projectContext, gaps: result.gaps },
        reasoning: result.reasoning,
      });

      if (result.gaps && Array.isArray(result.gaps)) {
        gaps.push(...result.gaps);
      }
    } catch (error) {
      logger.warn('LLM gap detection failed, falling back to basic checks', {
        error: error instanceof Error ? error.message : 'Unknown',
        projectId: project.id,
      });
      
      // Fallback to basic checks
      if (deliverables.length < 3) {
        gaps.push(`Project "${project.name}" has limited deliverables (${deliverables.length})`);
      }
    }

    // Always check quality issues (this is objective, not LLM-dependent)
    const lowQualityDeliverables = deliverables.filter(
      (d) => d.qualityScore && d.qualityScore < 70
    );

    if (lowQualityDeliverables.length > 0) {
      gaps.push(`${lowQualityDeliverables.length} low-quality deliverables need improvement`);
    }

    return gaps;
  }

  /**
   * Generate task suggestions using LLM - PROJECT-SPECIFIC
   */
  private async generateTaskSuggestions(
    healthAnalysis: ProjectHealthAnalysis
  ): Promise<TaskSuggestion[]> {
    // Build project context
    const projectsContext = healthAnalysis.projectAnalyses
      .map(
        (p) => `
**Project: ${p.projectName}**
- ID: ${p.projectId}
- Description: ${p.projectDescription}
- Tasks Completed: ${p.taskCount}
- Quality Score: ${p.quality}/100
- Identified Gaps:
${p.gaps.map((g) => `  - ${g}`).join('\n')}
`
      )
      .join('\n');

    const prompt = `You are an autonomous Product Owner analyzing a UX research workspace.

**Workspace Overview:**
- Overall Score: ${healthAnalysis.overallScore}/100
- Total Completed Tasks: ${healthAnalysis.completedTasks}
- Average Quality: ${healthAnalysis.averageQuality}/100

**Projects in This Workspace:**
${projectsContext}

**General Weaknesses:**
${healthAnalysis.weaknesses.map((w) => `- ${w}`).join('\n')}

**Your Mission:**
Generate 3-5 actionable tasks to improve SPECIFIC PROJECTS. Each task MUST:
1. Be tied to a specific project (include projectId and projectName)
2. Address a specific gap in that project
3. Be realistic and well-scoped
4. Include project context in the title and description

Example:
- ❌ BAD: "Conduct user testing"
- ✅ GOOD: "Conduct user testing for Rituel app breakfast ritual onboarding flow"

Respond in JSON format:
{
  "tasks": [
    {
      "projectId": "uuid-of-project",
      "projectName": "Project Name",
      "title": "Clear, project-specific title",
      "description": "Detailed description mentioning the project and specific areas to focus on (100-200 words)",
      "type": "improvement|analysis|exploration|validation",
      "priority": 0-100,
      "reasoning": "Why this task matters for THIS project",
      "assignToRole": "UX Researcher|Data Analyst|Designer"
    }
  ]
}`;

    // ✅ NEW: Unified AI Service (Gemini 3 Pro for complex reasoning!)
    const aiResponse = await UnifiedAIService.complete({
      taskTitle: 'Generate strategic UX research tasks',
      taskDescription: 'Analyze project health and generate high-value actionable tasks',
      agentRole: 'product_owner',
      agentSeniority: 'senior',
      workspaceId: this.workspaceId,
      systemPrompt: 'You are an expert Product Owner for UX research projects. Generate high-value, project-specific actionable tasks.',
      userPrompt: prompt,
      priority: 'quality', // Task generation needs quality - Gemini 3 Pro!
      temperature: 0.7,
      jsonMode: true,
    });

    // Track cost
    await CostTrackingService.logApiCall({
      userId: this.workspaceOwnerId || undefined, // 💰 For credit deduction
      workspaceId: this.workspaceId,
      agentId: this.poAgentId,
      apiType: 'autonomous_task_generation',
      model: aiResponse.model,
      endpoint: '/chat/completions',
      inputTokens: aiResponse.inputTokens,
      outputTokens: aiResponse.outputTokens,
      executionTimeMs: aiResponse.latency,
    });

    const result = JSON.parse(aiResponse.content || '{"tasks":[]}');
    const tasks = result.tasks || [];

    // ✅ VALIDATE & FIX TASK TYPES (LLM sometimes returns invalid types like "design")
    const validTypes = new Set(['improvement', 'analysis', 'exploration', 'validation']);
    tasks.forEach((task: TaskSuggestion) => {
      if (!validTypes.has(task.type)) {
        logger.warn(`⚠️ Invalid task type "${task.type}" detected, mapping to "improvement"`, {
          taskTitle: task.title,
          originalType: task.type,
        });
        task.type = 'improvement' as any; // Default to improvement
      }
    });

    return tasks;
  }

  /**
   * LLM analysis of project
   */
  private async llmAnalyzeProject(
    tasks: Task[],
    deliverables: Deliverable[],
    avgQuality: number
  ): Promise<{
    gaps: string[];
    strengths: string[];
    weaknesses: string[];
    recommendations: string[];
  }> {
    const taskSummary = tasks.slice(0, 10).map((t) => ({
      title: t.title,
      status: t.status,
    }));

    const deliverableSummary = deliverables.slice(0, 10).map((d) => ({
      type: d.type,
      quality: d.qualityScore,
    }));

    const prompt = `Analyze this UX research project:

**Recent Tasks:**
${JSON.stringify(taskSummary, null, 2)}

**Recent Deliverables:**
${JSON.stringify(deliverableSummary, null, 2)}

**Average Quality:** ${avgQuality}/100

Identify gaps, strengths, weaknesses, and recommendations.

Respond in JSON:
{
  "gaps": ["Gap 1", "Gap 2"],
  "strengths": ["Strength 1", "Strength 2"],
  "weaknesses": ["Weakness 1", "Weakness 2"],
  "recommendations": ["Rec 1", "Rec 2"]
}`;

    // ✅ NEW: Unified AI Service (intelligent routing + cost optimization)
    const aiResponse = await UnifiedAIService.complete({
      taskTitle: 'Project health analysis',
      taskDescription: prompt,
      agentRole: 'product_owner',
      agentSeniority: 'senior',
      workspaceId: this.workspaceId,
      systemPrompt: 'You are a UX research analyst with deep expertise in product strategy.',
      userPrompt: prompt,
      priority: 'cost', // AutoPO can use cheaper models
      temperature: 0.5,
      jsonMode: true,
    });

    // Track cost (UnifiedAIService already tracks, but keep legacy for now)
    await CostTrackingService.logApiCall({
      userId: this.workspaceOwnerId || undefined, // 💰 For credit deduction
      workspaceId: this.workspaceId,
      agentId: this.poAgentId,
      apiType: 'autonomous_project_analysis',
      model: aiResponse.model,
      endpoint: '/chat/completions',
      inputTokens: aiResponse.inputTokens,
      outputTokens: aiResponse.outputTokens,
      executionTimeMs: aiResponse.latency,
    });

    const result = JSON.parse(aiResponse.content || '{}');
    return {
      gaps: result.gaps || [],
      strengths: result.strengths || [],
      weaknesses: result.weaknesses || [],
      recommendations: result.recommendations || [],
    };
  }

  /**
   * Find suitable agent for task
   * PRIORITY ORDER:
   * 1. Exact role match (visible agents)
   * 2. Senior visible agent
   * 3. Any visible agent
   * 4. Exact role match (background agents)
   * 5. Any background agent
   * 6. ONLY if NO agents exist → create virtual agent
   */
  private async findSuitableAgent(role: string): Promise<Agent | null> {
    const agentRepo = AppDataSource.getRepository(Agent);
    const agents = await agentRepo.find({
      where: { 
        workspace: { id: this.workspaceId },
        isActive: true, // ✅ Only active agents
      },
      relations: ['workspace'],
    });

    // Extended role matching with more keywords
    const roleKeywords: Record<string, { keywords: string[]; defaultRole: string; defaultSkills: string[] }> = {
      'UX Researcher': { 
        keywords: ['researcher', 'ux', 'user', 'research'], 
        defaultRole: 'ux_researcher',
        defaultSkills: ['user_research', 'interviews', 'surveys', 'usability_testing']
      },
      'Data Analyst': { 
        keywords: ['analyst', 'data', 'analytics', 'metrics'], 
        defaultRole: 'data_analyst',
        defaultSkills: ['data_analysis', 'visualization', 'reporting', 'metrics']
      },
      'Designer': { 
        keywords: ['designer', 'design', 'ui', 'visual', 'wireframe'], 
        defaultRole: 'ux_designer',
        defaultSkills: ['wireframing', 'prototyping', 'ui_design', 'visual_design']
      },
      'Product Manager': { 
        keywords: ['product', 'manager', 'pm', 'strategy'], 
        defaultRole: 'product_manager',
        defaultSkills: ['strategy', 'roadmap', 'prioritization', 'stakeholder_management']
      },
      'Content Strategist': { 
        keywords: ['content', 'writer', 'copy', 'ux_writing'], 
        defaultRole: 'content_strategist',
        defaultSkills: ['ux_writing', 'content_strategy', 'microcopy', 'documentation']
      },
    };

    const visibleAgents = agents.filter(a => a.isVisible !== false);
    const backgroundAgents = agents.filter(a => a.isAutoCreated === true);

    // ========================================
    // STEP 1: Try exact role match (visible)
    // ========================================
    for (const [agentRole, config] of Object.entries(roleKeywords)) {
      if (role.toLowerCase().includes(agentRole.toLowerCase())) {
        const matchingAgent = visibleAgents.find((a) =>
          config.keywords.some((kw) => a.role.toLowerCase().includes(kw))
        );
        if (matchingAgent) {
          logger.info('✅ Found matching visible agent', { agentId: matchingAgent.id, role: matchingAgent.role });
          return matchingAgent;
        }
      }
    }

    // ========================================
    // STEP 2: Senior visible agent fallback
    // ========================================
    const seniorAgent = visibleAgents.find((a) => a.seniorityLevel === 'senior' || a.seniorityLevel === 'lead');
    if (seniorAgent) {
      logger.info('✅ Using senior visible agent as fallback', { agentId: seniorAgent.id, role: seniorAgent.role });
      return seniorAgent;
    }

    // ========================================
    // STEP 3: Any visible agent
    // ========================================
    if (visibleAgents.length > 0) {
      const anyVisible = visibleAgents[0];
      logger.info('✅ Using first available visible agent', { agentId: anyVisible.id, role: anyVisible.role });
      return anyVisible;
    }

    // ========================================
    // STEP 4: Exact role match (background)
    // ========================================
    for (const [agentRole, config] of Object.entries(roleKeywords)) {
      if (role.toLowerCase().includes(agentRole.toLowerCase())) {
        const matchingAgent = backgroundAgents.find((a) =>
          config.keywords.some((kw) => a.role.toLowerCase().includes(kw))
        );
        if (matchingAgent) {
          logger.info('✅ Found matching background agent', { agentId: matchingAgent.id, role: matchingAgent.role });
          return matchingAgent;
        }
      }
    }

    // ========================================
    // STEP 5: Any background agent
    // ========================================
    if (backgroundAgents.length > 0) {
      const anyBackground = backgroundAgents[0];
      logger.info('✅ Using existing background agent', { agentId: anyBackground.id, role: anyBackground.role });
      return anyBackground;
    }

    // ========================================
    // STEP 6: ONLY create virtual agent if ZERO agents exist
    // ========================================
    if (agents.length === 0) {
      logger.info('🤖 No agents in workspace, creating virtual background agent', {
        workspaceId: this.workspaceId,
        requiredRole: role,
      });
      return await this.createVirtualAgent(role, roleKeywords);
    }

    // This should never happen, but just in case
    logger.warn('⚠️ No suitable agent found, returning null', {
      workspaceId: this.workspaceId,
      requiredRole: role,
      totalAgents: agents.length,
    });
    return null;
  }

  /**
   * 🎯 Create a virtual (background) agent for a specific role
   * These agents are NOT visible in the workspace but can execute tasks
   */
  private async createVirtualAgent(
    role: string, 
    roleKeywords: Record<string, { keywords: string[]; defaultRole: string; defaultSkills: string[] }>
  ): Promise<Agent | null> {
    const agentRepo = AppDataSource.getRepository(Agent);
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    
    try {
      const workspace = await workspaceRepo.findOne({ where: { id: this.workspaceId } });
      if (!workspace) {
        logger.error('❌ Workspace not found for virtual agent creation', { workspaceId: this.workspaceId });
        return null;
      }

      // Determine the best role config for this request
      let selectedConfig = {
        name: 'Background Assistant',
        role: 'general_assistant',
        skills: ['research', 'analysis', 'documentation'],
      };

      for (const [agentRole, config] of Object.entries(roleKeywords)) {
        if (role.toLowerCase().includes(agentRole.toLowerCase()) ||
            config.keywords.some(kw => role.toLowerCase().includes(kw))) {
          selectedConfig = {
            name: `Background ${agentRole}`,
            role: config.defaultRole,
            skills: config.defaultSkills,
          };
          break;
        }
      }

      // Create the virtual agent
      const virtualAgent = agentRepo.create({
        workspace,
        name: selectedConfig.name,
        role: selectedConfig.role,
        seniorityLevel: 'mid', // Background agents are mid-level
        color: '#8B5CF6', // Purple for background agents
        profilePicture: null,
        avatarConfig: null,
        position: { x: 0, y: 0, rotation: 0 }, // Not displayed, but required
        personalityTraits: {
          communicationStyle: 'formal',
          decisionMaking: 'data-driven',
          workStyle: 'thorough',
        },
        llmProvider: 'google',
        llmModel: 'gemini-2.0-flash', // Cost-efficient for background work
        systemPrompt: `You are ${selectedConfig.name}, a virtual AI assistant specialized in ${selectedConfig.role.replace(/_/g, ' ')}. 
You work behind the scenes to help complete tasks that require your expertise.
Be thorough, professional, and deliver high-quality results.`,
        temperature: 0.7,
        skills: selectedConfig.skills,
        reportsTo: null,
        canApproveDecisions: false,
        status: 'idle',
        isActive: true,
        isVisible: false, // 🎯 NOT visible in workspace
        isAutoCreated: true, // 🎯 Marked as auto-created
      });

      const savedAgent = await agentRepo.save(virtualAgent);
      
      logger.info('✅ Virtual background agent created', {
        agentId: savedAgent.id,
        name: savedAgent.name,
        role: savedAgent.role,
        workspaceId: this.workspaceId,
        isVisible: savedAgent.isVisible,
        isAutoCreated: savedAgent.isAutoCreated,
      });

      return savedAgent;
    } catch (error) {
      logger.error('❌ Failed to create virtual agent', {
        error: error instanceof Error ? error.message : 'Unknown error',
        workspaceId: this.workspaceId,
        requestedRole: role,
      });
      return null;
    }
  }

  /**
   * 🔄 AUTO-IMPROVE REJECTED TASK
   * Analyzes why task was rejected and tries to improve it
   */
  async improveRejectedTask(taskId: string): Promise<{
    improved: boolean;
    newQuality?: number;
    improvementReasoning?: string;
    changesApplied?: string[];
  }> {
    const autonomousTaskRepo = AppDataSource.getRepository(AutonomousTask);
    const task = await autonomousTaskRepo.findOne({
      where: { id: taskId },
      relations: ['assignedTo'],
    });

    if (!task || task.status !== 'rejected') {
      logger.warn('⚠️ Task not found or not rejected', { taskId, status: task?.status });
      return { improved: false };
    }

    // Check max improvement attempts (prevent infinite loop)
    const MAX_ATTEMPTS = 2;
    if (task.improvementAttempts >= MAX_ATTEMPTS) {
      logger.warn('⚠️ Max improvement attempts reached', { taskId, attempts: task.improvementAttempts });
      return { improved: false };
    }

    // Save original version on first improvement
    if (!task.originalVersion) {
      task.originalVersion = {
        title: task.title,
        description: task.description,
        reasoning: task.reasoning,
        predictedQuality: task.predictedQuality?.score || 0,
      };
    }

    logger.info('🔄 Starting task improvement', {
      taskId,
      currentAttempt: task.improvementAttempts + 1,
      currentQuality: task.predictedQuality?.score,
      rejectionReason: task.autoRejectionReason,
    });

    // Use LLM to improve the task
    const prompt = `You are an AI Product Owner improving a rejected task.

**Current Task:**
Title: ${task.title}
Description: ${task.description}
Reasoning: ${task.reasoning}
Type: ${task.type}
Assigned Role: ${task.assignedTo?.role || 'Unknown'}

**Rejection Details:**
Predicted Quality: ${task.predictedQuality?.score || 0}/100
Reason: ${task.autoRejectionReason}
Quality Factors:
- Past Performance: ${task.predictedQuality?.factors?.pastPerformance || 0}/10
- Context Quality: ${task.predictedQuality?.factors?.contextQuality || 0}/10
- Agent Capability: ${task.predictedQuality?.factors?.agentCapability || 0}/10

**Your Goal:**
Improve this task to increase its predicted quality. Focus on:
1. Making the title more specific and actionable
2. Adding concrete details to the description
3. Clarifying expected outcomes
4. Adding context that helps the agent succeed
5. Breaking down complex requirements
6. Specifying measurable success criteria

Return a JSON response with:
{
  "improvedTitle": "New improved title",
  "improvedDescription": "New improved description with more details and clarity",
  "improvedReasoning": "Why this task is now better and more likely to succeed",
  "changesApplied": ["Change 1", "Change 2", "Change 3"],
  "improvementStrategy": "Overall strategy used to improve"
}`;

    try {
      // ✅ NEW: Unified AI Service
      const aiResponse = await UnifiedAIService.complete({
        taskTitle: 'Improve task quality',
        taskDescription: 'Enhance task based on failure analysis',
        agentRole: 'product_owner',
        agentSeniority: 'senior',
        workspaceId: this.workspaceId,
        systemPrompt: 'You are an expert AI Product Owner improving task quality.',
        userPrompt: prompt,
        priority: 'quality', // Task improvement needs quality
        temperature: 0.7,
        jsonMode: true,
      });

      // ✅ Track cost
      await CostTrackingService.logApiCall({
        userId: this.workspaceOwnerId || undefined, // 💰 For credit deduction
        workspaceId: this.workspaceId,
        agentId: this.poAgentId,
        taskId: task.id,
        apiType: 'autonomous_task_improvement',
        model: aiResponse.model,
        endpoint: '/chat/completions',
        inputTokens: aiResponse.inputTokens,
        outputTokens: aiResponse.outputTokens,
        executionTimeMs: aiResponse.latency,
      });

      const improvement = JSON.parse(aiResponse.content || '{}');

      // Apply improvements
      const previousTitle = task.title;
      const previousDescription = task.description;
      const previousQuality = task.predictedQuality?.score || 0;

      task.title = improvement.improvedTitle || task.title;
      task.description = improvement.improvedDescription || task.description;
      task.reasoning = improvement.improvedReasoning || task.reasoning;

      // Re-predict quality with improved version
      const newPrediction = await QualityPredictorService.predictTaskQuality(
        task.title,
        task.description,
        task.assignedTo!.id,
        this.workspaceId,
        70 // Use same threshold
      );

      const newQuality = newPrediction.score;

      // Track improvement history
      if (!task.improvementHistory) {
        task.improvementHistory = [];
      }

      task.improvementHistory.push({
        attemptNumber: task.improvementAttempts + 1,
        improvedAt: new Date(),
        previousTitle,
        previousDescription,
        previousQuality,
        newQuality,
        improvementReasoning: improvement.improvementStrategy || 'Auto-improved by PO Agent',
        changesApplied: improvement.changesApplied || [],
      });

      task.improvementAttempts += 1;
      task.predictedQuality = newPrediction;

      // Check if improvement was successful
      if (newPrediction.shouldAutoRun) {
        // Success! Task improved enough to be approved
        task.status = 'approved';
        task.autoApproved = true;
        task.autoRejectionReason = undefined;

        await autonomousTaskRepo.save(task);

        logger.info('✅ Task improved successfully and auto-approved', {
          taskId,
          previousQuality,
          newQuality,
          improvementAttempt: task.improvementAttempts,
        });

        return {
          improved: true,
          newQuality,
          improvementReasoning: improvement.improvementStrategy,
          changesApplied: improvement.changesApplied || [],
        };
      } else {
        // Still not good enough, but save progress
        task.status = 'rejected';
        task.autoRejectionReason = `Still below threshold after ${task.improvementAttempts} improvements (${newQuality}/100)`;

        await autonomousTaskRepo.save(task);

        logger.warn('⚠️ Task improved but still below threshold', {
          taskId,
          previousQuality,
          newQuality,
          improvement: newQuality - previousQuality,
          improvementAttempt: task.improvementAttempts,
        });

        return {
          improved: false,
          newQuality,
          improvementReasoning: improvement.improvementStrategy,
          changesApplied: improvement.changesApplied || [],
        };
      }
    } catch (error) {
      logger.error('❌ Failed to improve task', { taskId, error });
      return { improved: false };
    }
  }

  /**
   * 🧠 INITIAL DEEP ANALYSIS
   * AI analyzes project and decides if work is needed
   * Returns: Should we work? What are the goals?
   */
  async initialDeepAnalysis(): Promise<{
    needsWork: boolean;
    reasoning: string;
    goals?: {
      targetQualityScore: number;
      identifiedGaps: string[];
      estimatedCycles: number;
      targetCompletionCriteria: string;
    };
  }> {
    logger.info('🧠 AI performing initial deep analysis');

    const taskRepo = AppDataSource.getRepository(Task);
    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    // Get workspace data
    const workspace = await workspaceRepo.findOne({
      where: { id: this.workspaceId },
      relations: ['projects'],
    });

    // ✅ CHECK: Does workspace have any projects?
    if (!workspace || !workspace.projects || workspace.projects.length === 0) {
      logger.warn('⚠️ No projects found in workspace', {
        workspaceId: this.workspaceId,
      });
      return {
        needsWork: false,
        reasoning: 'No projects found. Please create a project first before activating autonomous mode.',
      };
    }

    // Get all tasks and deliverables
    const allTasks = await taskRepo
      .createQueryBuilder('task')
      .innerJoin('task.project', 'project')
      .where('project.workspaceId = :workspaceId', { workspaceId: this.workspaceId })
      .getMany();

    const completedTasks = allTasks.filter((t) => t.status === 'completed');
    const totalTasks = allTasks.length;

    const taskIds = completedTasks.map((t) => t.id);
    const deliverables = taskIds.length > 0
      ? await deliverableRepo
          .createQueryBuilder('deliverable')
          .where('deliverable.taskId IN (:...taskIds)', { taskIds })
          .getMany()
      : [];

    // Calculate current quality
    const qualityScores = deliverables
      .filter((d) => d.qualityScore !== null && d.qualityScore !== undefined)
      .map((d) => d.qualityScore as number);
    const avgQuality = qualityScores.length > 0
      ? qualityScores.reduce((sum, score) => sum + score, 0) / qualityScores.length
      : 0;

    // Prepare data for AI
    const analysisData = {
      totalProjects: workspace?.projects?.length || 0,
      totalTasks,
      completedTasks: completedTasks.length,
      completionRate: totalTasks > 0 ? (completedTasks.length / totalTasks) * 100 : 0,
      deliverableCount: deliverables.length,
      averageQuality: avgQuality,
      deliverableTypes: deliverables.map((d) => d.type),
      recentTaskTitles: allTasks.slice(0, 10).map((t) => t.title),
    };

    // Ask AI: Should we work? What's needed?
    const prompt = `You are an autonomous Product Owner AI analyzing a UX research workspace.

**Current State:**
- Projects: ${analysisData.totalProjects}
- Total Tasks: ${analysisData.totalTasks} (${analysisData.completedTasks} completed = ${analysisData.completionRate.toFixed(1)}%)
- Deliverables: ${analysisData.deliverableCount}
- Average Quality: ${avgQuality.toFixed(1)}/100
- Deliverable Types: ${Array.from(new Set(analysisData.deliverableTypes)).join(', ') || 'None'}

**Recent Tasks:**
${analysisData.recentTaskTitles.map((title, i) => `${i + 1}. ${title}`).join('\n') || 'No tasks yet'}

**Your Decision:**
Analyze this workspace deeply and decide:
1. Does this project need AI autonomous work right now?
2. If YES: What quality score should we target? What gaps exist? How many work cycles needed?
3. If NO: Why not? (e.g., "Project is already excellent", "No meaningful gaps", "Too early")

Respond in JSON:
{
  "needsWork": true/false,
  "reasoning": "Detailed explanation of your decision",
  "currentQualityAssessment": "Your assessment of current state",
  "goals": {
    "targetQualityScore": 85,
    "identifiedGaps": ["Gap 1", "Gap 2"],
    "estimatedCycles": 5,
    "targetCompletionCriteria": "What needs to be achieved"
  }
}

If needsWork is false, you can omit the "goals" object.`;

    // ✅ NEW: Unified AI Service - Deep strategic analysis
    const aiResponse = await UnifiedAIService.complete({
      taskTitle: 'Deep workspace analysis',
      taskDescription: 'Strategic decision on autonomous work needs',
      agentRole: 'product_owner',
      agentSeniority: 'senior',
      workspaceId: this.workspaceId,
      systemPrompt: 'You are an autonomous Product Owner AI. Make smart decisions about when to work and when to pause. Be conservative - only work if truly needed.',
      userPrompt: prompt,
      priority: 'quality', // Strategic decisions need Gemini 3 Pro!
      temperature: 0.3,
      jsonMode: true,
    });

    // Track cost
    await CostTrackingService.logApiCall({
      userId: this.workspaceOwnerId || undefined, // 💰 For credit deduction
      workspaceId: this.workspaceId,
      agentId: this.poAgentId,
      apiType: 'autonomous_deep_analysis',
      model: aiResponse.model,
      endpoint: '/chat/completions',
      inputTokens: aiResponse.inputTokens,
      outputTokens: aiResponse.outputTokens,
      executionTimeMs: aiResponse.latency,
    });

    const result = JSON.parse(aiResponse.content || '{}');

    logger.info('🧠 AI analysis complete', {
      needsWork: result.needsWork,
      reasoning: result.reasoning,
    });

    return {
      needsWork: result.needsWork || false,
      reasoning: result.reasoning || 'No reasoning provided',
      goals: result.goals || undefined,
    };
  }

  /**
   * ✅ CHECK GOAL COMPLETION
   * AI evaluates if goals are reached
   */
  async checkGoalCompletion(currentGoals: any): Promise<{
    goalsReached: boolean;
    reasoning: string;
    recommendations: string;
  }> {
    const taskRepo = AppDataSource.getRepository(Task);
    const deliverableRepo = AppDataSource.getRepository(Deliverable);

    // Get current project state
    const allTasks = await taskRepo
      .createQueryBuilder('task')
      .innerJoin('task.project', 'project')
      .where('project.workspaceId = :workspaceId', { workspaceId: this.workspaceId })
      .getMany();

    const completedTasks = allTasks.filter((t) => t.status === 'completed');
    const taskIds = completedTasks.map((t) => t.id);
    const deliverables = taskIds.length > 0
      ? await deliverableRepo
          .createQueryBuilder('deliverable')
          .where('deliverable.taskId IN (:...taskIds)', { taskIds })
          .getMany()
      : [];

    const qualityScores = deliverables
      .filter((d) => d.qualityScore !== null && d.qualityScore !== undefined)
      .map((d) => d.qualityScore as number);
    const avgQuality = qualityScores.length > 0
      ? qualityScores.reduce((sum, score) => sum + score, 0) / qualityScores.length
      : 0;

    // Ask AI: Goals reached?
    const prompt = `You are an autonomous Product Owner AI evaluating goal completion.

**Original Goals:**
- Target Quality: ${currentGoals.targetQualityScore}/100
- Identified Gaps: ${currentGoals.identifiedGaps.join(', ')}
- Estimated Cycles: ${currentGoals.estimatedCycles}
- Cycles Completed: ${currentGoals.cyclesCompleted}

**Current State:**
- Current Quality: ${avgQuality.toFixed(1)}/100
- Completed Tasks: ${completedTasks.length}
- Deliverables: ${deliverables.length}

**Decision Time:**
Have we achieved our goals? Should we:
1. CONTINUE: More work needed
2. SUCCESS: Goals reached, pause for 7 days
3. PLATEAU: No improvement, stop for now

Respond in JSON:
{
  "goalsReached": true/false,
  "reasoning": "Why you think goals are/aren't reached",
  "recommendations": "What should happen next",
  "confidenceScore": 0-100
}`;

    // ✅ NEW: Unified AI Service - Goal evaluation
    const aiResponse = await UnifiedAIService.complete({
      taskTitle: 'Goal completion evaluation',
      taskDescription: 'Evaluate if autonomous goals are reached',
      agentRole: 'product_owner',
      agentSeniority: 'senior',
      workspaceId: this.workspaceId,
      systemPrompt: 'You are an autonomous Product Owner AI. Objectively evaluate goal completion.',
      userPrompt: prompt,
      priority: 'cost', // Simple evaluation can use cheaper model
      temperature: 0.2,
      jsonMode: true,
    });
    
    await CostTrackingService.logApiCall({
      userId: this.workspaceOwnerId || undefined, // 💰 For credit deduction
      workspaceId: this.workspaceId,
      agentId: this.poAgentId,
      apiType: 'autonomous_goal_evaluation',
      model: aiResponse.model,
      endpoint: '/chat/completions',
      inputTokens: aiResponse.inputTokens,
      outputTokens: aiResponse.outputTokens,
      executionTimeMs: aiResponse.latency,
    });

    const result = JSON.parse(aiResponse.content || '{}');

    return {
      goalsReached: result.goalsReached || false,
      reasoning: result.reasoning || '',
      recommendations: result.recommendations || '',
    };
  }
}


