import { Router, Response } from 'express';
import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';
import { Workspace } from '../models/Workspace';
import { User } from '../models/User';
import { Wireframe } from '../models/Wireframe';
import { UIDesign } from '../models/UIDesign';
import { Deliverable } from '../models/Deliverable';
import { authenticate, AuthRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validation';
import { z } from 'zod';
import { logger } from '../config/logger';
import { ProductAnalysisService } from '../services/ProductAnalysisService';
import { AgentTeamGenerator } from '../services/AgentTeamGenerator';
import { emitToWorkspace } from '../websocket/WebSocketService';

const router = Router();

// All product routes require authentication
router.use(authenticate);

/**
 * POST /api/products/analyze
 * REMOVED: Pre-analysis feature disabled
 * The analysis is now done as part of /create
 */

/**
 * POST /api/products/refine-prompt
 * Conversational refinement of product idea
 */
const refineSchema = z.object({
  prompt: z.string().min(10),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string(),
  })).optional(),
  workspaceId: z.string().uuid(),
});

router.post('/refine-prompt', validateBody(refineSchema), async (req: AuthRequest, res: Response) => {
  try {
    const { prompt, history, workspaceId } = req.body;
    
    const result = await ProductAnalysisService.refinePrompt(prompt, history, workspaceId, req.userId);
    
    res.json({
      data: result,
      message: 'Prompt refined',
    });
  } catch (error) {
    logger.error('Refine prompt error', { error });
    res.status(500).json({ error: 'Failed to refine prompt' });
  }
});

/**
 * POST /api/products/create
 * Create a Digital Office (project + agents + tasks) in one call
 */
const createSchema = z.object({
  prompt: z.string().min(10),
  workspaceId: z.string().uuid(),
  name: z.string().min(1).optional(), // Optional: AI will generate if not provided
  // Allow overriding AI suggestions
  layout: z.string().optional(),
  agents: z.array(z.object({
    role: z.string(),
    reason: z.string(),
    priority: z.number(),
    tools: z.array(z.string()),
  })).optional(),
  tasks: z.array(z.object({
    title: z.string(),
    description: z.string(),
    assignToRole: z.string(),
    tool: z.string(),
    priority: z.enum(['high', 'medium', 'low']),
    estimatedMinutes: z.number(),
  })).optional(),
  conversationContext: z.object({
    history: z.array(z.any()),
    gatheredInfo: z.record(z.any()),
  }).optional(),
});

router.post('/create', validateBody(createSchema), async (req: AuthRequest, res: Response) => {
  try {
    const { prompt, workspaceId, name, layout, agents, tasks, conversationContext } = req.body;

    logger.info('🏢 Creating Digital Office', {
      userId: req.userId,
      workspaceId,
      hasCustomAgents: !!agents,
      hasCustomTasks: !!tasks,
    });

    // Verify workspace ownership
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId, owner: { id: req.userId } },
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    // Emit progress: stage 1
    emitToWorkspace(workspaceId, 'office_creation_progress', {
      stage: 'analyzing',
      message: 'Understanding your vision...',
      progress: 15,
    });

    // 1. Analyze product (or use provided suggestions)
    const analysis = await ProductAnalysisService.analyzeProduct(prompt, workspaceId, conversationContext, req.userId);
    
    const finalLayout = layout || analysis.suggestedLayout;
    const finalAgents = agents || analysis.suggestedAgents;
    const finalTasks = tasks || analysis.suggestedTasks;

    // Generate professional project name with proper formatting
    // Convert productType like 'mobile_app' to 'Mobile App'
    const formatForTitle = (str: string): string => {
      return str
        .replace(/_/g, ' ')  // Replace underscores with spaces
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ');
    };
    
    const typeLabel = formatForTitle(analysis.productType);
    const keyword = analysis.keywords?.[0] || '';
    const keywordLabel = formatForTitle(keyword);
    const projectName = name || (keywordLabel ? `${keywordLabel} ${typeLabel}` : `${typeLabel} Project`);

    // Emit progress: stage 2
    emitToWorkspace(workspaceId, 'office_creation_progress', {
      stage: 'assembling_team',
      message: 'Handpicking your expert team...',
      progress: 40,
    });

    // 2. CLEANUP FIRST: Delete old auto-created agents BEFORE creating anything new
    // This prevents orphaned projects if cleanup fails
    const agentRepo = AppDataSource.getRepository('Agent');
    const existingAutoAgents = await agentRepo.find({
      where: { 
        workspace: { id: workspaceId },
        isAutoCreated: true,
      },
    });

    if (existingAutoAgents.length > 0) {
      logger.info('🧹 Cleaning up old auto-created agents before new project', {
        workspaceId,
        agentCount: existingAutoAgents.length,
        agents: existingAutoAgents.map((a: any) => ({ id: a.id, name: a.name, role: a.role })),
      });

      // Cleanup related records before deleting agents
      const taskRepo = AppDataSource.getRepository('Task');
      const agentActionRepo = AppDataSource.getRepository('AgentAction');
      const wireframeRepo = AppDataSource.getRepository('Wireframe');
      const uiDesignRepo = AppDataSource.getRepository('UIDesign');
      const agentMemoryRepo = AppDataSource.getRepository('AgentMemory');
      const userAgentChatRepo = AppDataSource.getRepository('UserAgentChat');

      // Cleanup all agents in parallel (each agent's cleanup is independent)
      const cleanupResults = await Promise.allSettled(
        existingAutoAgents.map(async (agent: any) => {
          // 1. Unassign tasks from this agent
          await taskRepo.update({ assignedTo: { id: agent.id } }, { assignedTo: null });
          // 2. Unlink child agents reporting to this one
          await agentRepo.update({ reportsTo: { id: agent.id } }, { reportsTo: null });
          // 3. Delete agent_actions related to this agent
          await agentActionRepo.delete({ agent: { id: agent.id } });
          // 4. Delete wireframes created by this agent
          await wireframeRepo.delete({ agent: { id: agent.id } });
          // 5. Delete UI designs created by this agent
          await uiDesignRepo.delete({ agent: { id: agent.id } });
          // 6. Delete agent memories
          await agentMemoryRepo.delete({ agent: { id: agent.id } });
          // 7. Delete user-agent chat messages
          await userAgentChatRepo.delete({ agent: { id: agent.id } });
          return agent;
        })
      );

      // Collect agents that were successfully cleaned up
      const cleanedAgents = cleanupResults
        .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled')
        .map(r => r.value);

      const failedCount = cleanupResults.filter(r => r.status === 'rejected').length;
      if (failedCount > 0) {
        logger.warn('⚠️ Some agent cleanups failed, skipping those agents', { failedCount });
      }

      // Only delete agents that were successfully cleaned up
      if (cleanedAgents.length > 0) {
        await agentRepo.remove(cleanedAgents);
        logger.info('✅ Old agents cleaned up', { deletedCount: cleanedAgents.length });
      }
    }

    // Emit progress: stage 3
    emitToWorkspace(workspaceId, 'office_creation_progress', {
      stage: 'setting_up_workspace',
      message: 'Setting up your workspace...',
      progress: 60,
    });

    // 3. NOW create the project (after cleanup succeeded)
    const projectRepo = AppDataSource.getRepository(Project);
    const project = projectRepo.create({
      workspace: { id: workspaceId },
      name: projectName,
      description: prompt,
      status: 'active',
      projectType: analysis.productType,
      industry: analysis.industry,
      projectCategory: analysis.projectCategory,
      stage: 'discovery',
      dashboardLayout: finalLayout,
      productAnalysis: {
        productType: analysis.productType,
        complexity: analysis.complexity,
        suggestedAgents: finalAgents.map((a: { role: string }) => a.role),
        suggestedTasks: finalTasks.map((t: { title: string }) => t.title),
        keywords: analysis.keywords,
        confidence: analysis.confidence,
        // 🧠 Save the "Senior CTO" reasoning so Admins can see why
        intent: analysis.projectIntent, 
        reasoning: analysis.projectIntent?.reasoning,
      },
      // 🚀 PERSIST SMART INTENT: Save detected platforms to Technical Context
      // This ensures PlatformContext utility works correctly for this project
      technicalContext: {
        platform: analysis.projectIntent?.targetPlatforms || ['web'],
        techStack: [],
        integrations: [],
      },
      targetAudience: analysis.targetAudience,
      goals: analysis.goals,
      competitorsAndReferences: analysis.competitorsAndReferences,
      // 🎨 Persist Visual Identity to Design Requirements
      designRequirements: {
        designSystemNeeded: true,
        visualIdentity: analysis.visualIdentity,
      },
      isAutonomous: false,
    });

    await projectRepo.save(project);

    // Emit progress: stage 4
    emitToWorkspace(workspaceId, 'office_creation_progress', {
      stage: 'creating_agents',
      message: 'Your agents are getting ready...',
      progress: 75,
    });

    // 4. Create fresh agent team
    const createdAgents = await AgentTeamGenerator.createAgentTeam(
      workspaceId,
      finalAgents
    );

    // Emit progress: stage 5
    emitToWorkspace(workspaceId, 'office_creation_progress', {
      stage: 'assigning_tasks',
      message: 'Assigning tasks to your team...',
      progress: 90,
    });

    // 4. Initialize Dynamic Workflow (instead of legacy TaskPlanGenerator)
    const { workflowExecutionService } = await import('../services/WorkflowExecutionService');
    
    // Run in background to prevent blocking response too long
    workflowExecutionService.initializeDynamicWorkflow(
      project.id,
      req.userId || '',
      createdAgents,
      finalTasks,
      prompt,
      analysis // 🚀 PASS RICH CONTEXT to workflow
    ).catch(err => {
      logger.error('❌ Failed to initialize dynamic workflow', { error: err });
    });

    // 5. Emit WebSocket event
    emitToWorkspace(workspaceId, 'digital_office_created', {
      projectId: project.id,
      projectName: project.name,
      layout: finalLayout,
      agentCount: createdAgents.length,
      taskCount: finalTasks.length,
    });

    logger.info('✅ Digital Office created with Workflow Canvas', {
      projectId: project.id,
      layout: finalLayout,
      agentCount: createdAgents.length,
      workflow: 'initialized',
    });

    res.status(201).json({
      data: {
        project: {
          id: project.id,
          name: project.name,
          dashboardLayout: project.dashboardLayout,
          productAnalysis: project.productAnalysis,
        },
        agents: createdAgents.map(a => ({
          id: a.id,
          name: a.name,
          role: a.role,
          color: a.color,
        })),
        // Tasks will be generated by the workflow engine
        tasks: [], 
      },
      message: 'Digital Office created successfully',
    });
  } catch (error) {
    logger.error('Digital Office creation error', {
      userId: req.userId,
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    res.status(500).json({ error: 'Failed to create Digital Office' });
  }
});

/**
 * GET /api/products/:id/office
 * Get Digital Office data for a project
 */
router.get('/:id/office', async (req: AuthRequest, res: Response) => {
  try {
    const projectId = req.params.id;

    const projectRepo = AppDataSource.getRepository(Project);
    const project = await projectRepo
      .createQueryBuilder('project')
      .leftJoinAndSelect('project.workspace', 'workspace')
      .leftJoinAndSelect('workspace.owner', 'owner')
      .leftJoinAndSelect('project.tasks', 'tasks')
      .leftJoinAndSelect('tasks.assignedTo', 'agent')
      .where('project.id = :projectId', { projectId })
      .andWhere('owner.id = :userId', { userId: req.userId })
      .orderBy('tasks.order', 'ASC')
      .getOne();

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    // Get all agents in the workspace
    const agentRepo = AppDataSource.getRepository('Agent');
    let agents = await agentRepo.find({
      where: { 
        workspace: { id: project.workspace.id },
        isActive: true,
      },
      relations: ['reportsTo'],
      order: { createdAt: 'ASC' },
    });

    // FILTER: Only show agents relevant to this project
    // Priority 1: Agents in the current workflow execution
    // Priority 2: Agents with tasks assigned to this project
    const { workflowExecutionService } = await import('../services/WorkflowExecutionService');
    let execution = await workflowExecutionService.getActiveExecution(projectId);
    
    // 🔄 AUTO-MIGRATION: If project exists but no workflow, initialize one now
    if (!execution && agents.length > 0) {
      logger.info('🔄 Auto-initializing workflow for legacy project', {
        projectId,
        projectName: project.name,
        agentCount: agents.length,
        taskCount: project.tasks?.length || 0,
      });

      try {
        // Initialize workflow from existing project data
        await workflowExecutionService.initializeDynamicWorkflow(
          project.id,
          req.userId || '',
          agents as any, // Cast to any to handle legacy data structure
          project.tasks || [],
          project.description || `Legacy project: ${project.name}`,
          null // No fresh analysis for legacy auto-migration
        );
        
        // Re-fetch execution after creation
        execution = await workflowExecutionService.getActiveExecution(projectId);
        
        logger.info('✅ Workflow auto-initialized successfully', {
          projectId,
          executionId: execution?.id,
        });
      } catch (initError) {
        logger.error('❌ Failed to auto-initialize workflow', {
          projectId,
          error: initError instanceof Error ? initError.message : 'Unknown',
        });
        // Continue anyway - show the office without workflow
      }
    }
    
    if (execution && execution.nodes && execution.nodes.length > 0) {
      // 🧹 CLEANUP: Remove orphan nodes (nodes for agents that no longer exist)
      const activeAgentIds = new Set(agents.map((a: any) => a.id));
      const orphanNodes = execution.nodes.filter((node: any) => !activeAgentIds.has(node.id));
      
      if (orphanNodes.length > 0) {
        logger.info('🧹 Cleaning up orphan workflow nodes', {
          projectId,
          orphanNodeCount: orphanNodes.length,
          orphanNodeIds: orphanNodes.map((n: any) => n.id),
        });

        const orphanNodeIds = new Set(orphanNodes.map((n: any) => n.id));
        const cleanedNodes = execution.nodes.filter((n: any) => !orphanNodeIds.has(n.id));
        const cleanedEdges = execution.edges.filter(
          (e: any) => !orphanNodeIds.has(e.source) && !orphanNodeIds.has(e.target)
        );
        const cleanedNodeStates = { ...execution.nodeStates };
        orphanNodeIds.forEach((id: any) => delete cleanedNodeStates[id]);

        // Update execution in database
        const executionRepo = AppDataSource.getRepository('WorkflowExecution');
        await executionRepo.update(execution.id, {
          nodes: cleanedNodes,
          edges: cleanedEdges,
          nodeStates: cleanedNodeStates,
          stats: {
            ...execution.stats,
            totalNodes: cleanedNodes.length,
          },
        });

        // Update local copy for response
        execution.nodes = cleanedNodes;
        execution.edges = cleanedEdges;
        execution.nodeStates = cleanedNodeStates;
        
        logger.info('✅ Orphan nodes cleaned', {
          projectId,
          remainingNodes: cleanedNodes.length,
        });
      }

      // Get agent IDs from the workflow nodes (stored in node.data.agentId or node.data.agent.id)
      const workflowAgentIds = execution.nodes
        .map((node: any) => node.data?.agentId || node.data?.agent?.id || node.id)
        .filter(Boolean);
      agents = agents.filter((agent: any) => workflowAgentIds.includes(agent.id));
      
      logger.debug('Filtered agents by workflow execution', {
        projectId,
        executionId: execution.id,
        totalAgents: agents.length,
        workflowAgentIds,
      });
    } else {
      // Fallback: Filter by agents who have tasks assigned to this project
      const taskAgentIds = project.tasks
        ?.map((t: any) => t.assignedTo?.id)
        .filter(Boolean) || [];
      
      if (taskAgentIds.length > 0) {
        const uniqueTaskAgentIds = [...new Set(taskAgentIds)];
        agents = agents.filter((agent: any) => uniqueTaskAgentIds.includes(agent.id));
        
        logger.debug('Filtered agents by project tasks', {
          projectId,
          totalAgents: agents.length,
          taskAgentIds: uniqueTaskAgentIds,
        });
      }
    }

    res.json({
      data: {
        project: {
          id: project.id,
          name: project.name,
          description: project.description,
          dashboardLayout: project.dashboardLayout,
          productAnalysis: project.productAnalysis,
          isAutonomous: project.isAutonomous,
          autonomousCreditBudget: project.autonomousCreditBudget,
          status: project.status,
          workspaceId: project.workspace.id,
          websiteUrl: project.websiteUrl,
        },
        agents: agents,
        tasks: project.tasks,
        execution: execution ? {
          id: execution.id,
          status: execution.status,
          stats: execution.stats,
        } : null,
      },
    });
  } catch (error) {
    logger.error('Get office error', {
      projectId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to get Digital Office' });
  }
});

/**
 * POST /api/products/:id/toggle-autonomous
 * Toggle 24/7 autonomous mode
 */
router.post('/:id/toggle-autonomous', async (req: AuthRequest, res: Response) => {
  try {
    const projectId = req.params.id;
    const { enabled, creditBudget } = req.body;

    const projectRepo = AppDataSource.getRepository(Project);
    const project = await projectRepo
      .createQueryBuilder('project')
      .leftJoinAndSelect('project.workspace', 'workspace')
      .leftJoinAndSelect('workspace.owner', 'owner')
      .where('project.id = :projectId', { projectId })
      .andWhere('owner.id = :userId', { userId: req.userId })
      .getOne();

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    project.isAutonomous = enabled;
    if (creditBudget !== undefined) {
      project.autonomousCreditBudget = creditBudget;
    }

    await projectRepo.save(project);

    // Emit WebSocket event
    emitToWorkspace(project.workspace.id, 'autonomous_mode_changed', {
      projectId: project.id,
      isAutonomous: project.isAutonomous,
      creditBudget: project.autonomousCreditBudget,
    });

    logger.info('🤖 Autonomous mode toggled', {
      projectId,
      enabled: project.isAutonomous,
      creditBudget: project.autonomousCreditBudget,
    });

    res.json({
      data: {
        isAutonomous: project.isAutonomous,
        autonomousCreditBudget: project.autonomousCreditBudget,
      },
      message: `Autonomous mode ${enabled ? 'enabled' : 'disabled'}`,
    });
  } catch (error) {
    logger.error('Toggle autonomous error', {
      projectId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to toggle autonomous mode' });
  }
});

/**
 * POST /api/products/:id/run-all-tasks
 * Run all pending tasks in sequence
 */
router.post('/:id/run-all-tasks', async (req: AuthRequest, res: Response) => {
  try {
    const projectId = req.params.id;

    const projectRepo = AppDataSource.getRepository(Project);
    const project = await projectRepo
      .createQueryBuilder('project')
      .leftJoinAndSelect('project.workspace', 'workspace')
      .leftJoinAndSelect('workspace.owner', 'owner')
      .leftJoinAndSelect('project.tasks', 'tasks')
      .where('project.id = :projectId', { projectId })
      .andWhere('owner.id = :userId', { userId: req.userId })
      .getOne();

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    // Get pending tasks
    const pendingTasks = project.tasks.filter(t => t.status === 'pending');
    
    if (pendingTasks.length === 0) {
      res.json({ data: { message: 'No pending tasks to run' } });
      return;
    }

    // Import orchestrator and run tasks
    const { agentOrchestrator } = await import('../services/AgentOrchestrator');
    
    // Start tasks in sequence (they'll run asynchronously)
    for (const task of pendingTasks) {
      // Start each task (don't await - let them run in background)
      // runTask(taskId, continuationContext) overload
      agentOrchestrator.runTask(task.id, '').catch((err: Error) => {
        logger.error('Task execution error', { taskId: task.id, error: err.message });
      });
      
      // Small delay between starts to avoid overwhelming the system
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    res.json({
      data: {
        startedTasks: pendingTasks.length,
        taskIds: pendingTasks.map(t => t.id),
      },
      message: `Started ${pendingTasks.length} tasks`,
    });
  } catch (error) {
    logger.error('Run all tasks error', {
      projectId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to run tasks' });
  }
});

/**
 * GET /api/digital-office/:id/outcomes
 * Get achievements, deliverables, and key insights for a project
 * User-friendly outcome view - not raw task reports
 */
router.get('/:id/outcomes', async (req: AuthRequest, res: Response) => {
  try {
    const projectId = req.params.id;

    const projectRepo = AppDataSource.getRepository(Project);
    const project = await projectRepo
      .createQueryBuilder('project')
      .leftJoinAndSelect('project.workspace', 'workspace')
      .leftJoinAndSelect('workspace.owner', 'owner')
      .leftJoinAndSelect('project.tasks', 'tasks')
      .where('project.id = :projectId', { projectId })
      .andWhere('owner.id = :userId', { userId: req.userId })
      .getOne();

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }


    // Get repositories (using static imports)
    const wireframeRepo = AppDataSource.getRepository(Wireframe);
    const designRepo = AppDataSource.getRepository(UIDesign);
    const deliverableRepo = AppDataSource.getRepository(Deliverable);

    // Fetch all deliverables for the project
    const [wireframes, designs, deliverables] = await Promise.all([
      wireframeRepo.find({
        where: { project: { id: projectId } },
        order: { createdAt: 'DESC' },
        take: 10,
      }),
      designRepo.find({
        where: { project: { id: projectId } },
        order: { createdAt: 'DESC' },
        take: 10,
      }),
      deliverableRepo.find({
        where: { task: { project: { id: projectId } } },
        order: { createdAt: 'DESC' },
        take: 20,
      }),
    ]);

    // Get completed tasks for insights extraction
    const completedTasks = project.tasks?.filter(t => t.status === 'completed') || [];

    // Extract key insights from task results
    const keyInsights: string[] = [];
    for (const task of completedTasks) {
      if (task.result) {
        const result = typeof task.result === 'object' ? task.result : {};
        
        // Extract insights from various result formats
        if ((result as any).keyFindings && Array.isArray((result as any).keyFindings)) {
          keyInsights.push(...(result as any).keyFindings.slice(0, 3));
        }
        if ((result as any).recommendations && Array.isArray((result as any).recommendations)) {
          keyInsights.push(...(result as any).recommendations.slice(0, 2));
        }
        if ((result as any).insights && Array.isArray((result as any).insights)) {
          keyInsights.push(...(result as any).insights.slice(0, 3));
        }
        if ((result as any).summary && typeof (result as any).summary === 'string') {
          keyInsights.push((result as any).summary);
        }
      }
    }

    // Remove duplicates and limit
    const uniqueInsights = [...new Set(keyInsights)].slice(0, 10);

    // Build achievements object
    const achievements = {
      wireframes: wireframes.map(w => ({
        id: w.id,
        type: 'wireframe',
        title: (w.metadata as any)?.pageName || 'Wireframe',
        content: w.content, // Full SVG content for rendering
        deviceType: (w.metadata as any)?.deviceType || 'desktop',
        createdAt: w.createdAt,
      })),
      designs: designs.map(d => ({
        id: d.id,
        type: 'design',
        title: d.screenName || 'UI Design',
        content: d.content, // Full SVG content
        deviceType: d.deviceType,
        style: d.style,
        createdAt: d.createdAt,
      })),
      research: deliverables
        .filter(d => ['research', 'interview', 'survey', 'persona', 'journey_map', 'user_interview', 'survey_results', 'competitor_analysis', 'professional_document'].includes(d.type))
        .map(d => ({
          id: d.id,
          type: d.type,
          title: d.title || 'Research',
          summary: ((d.content as any)?.data?.summary || (d.content as any)?.data?.overview || d.description || '').substring(0, 200),
          // Include full content for professional documents - stored in formats.markdown
          fullContent: d.type === 'professional_document' 
            ? ((d.content as any)?.formats?.markdown || (d.content as any)?.formats?.html || (d.content as any)?.data?.content || '')
            : undefined,
          createdAt: d.createdAt,
        })),
      charts: deliverables
        .filter(d => ['chart', 'analytics_report', 'data_table', 'metrics_dashboard'].includes(d.type))
        .map(d => ({
          id: d.id,
          type: d.type,
          title: d.title || 'Chart',
          createdAt: d.createdAt,
        })),
    };

    // Generate summary
    const totalAchievements = achievements.wireframes.length + achievements.designs.length + 
                              achievements.research.length + achievements.charts.length;
    const completedTaskCount = completedTasks.length;
    const totalTaskCount = project.tasks?.length || 0;

    const summary = totalAchievements > 0
      ? `Your team has completed ${completedTaskCount} of ${totalTaskCount} tasks, producing ${achievements.wireframes.length} wireframes, ${achievements.designs.length} designs, and ${achievements.research.length} research deliverables.`
      : 'No deliverables yet. Run some tasks to see what your team achieves!';

    logger.info('📊 Outcomes fetched', {
      projectId,
      wireframeCount: achievements.wireframes.length,
      designCount: achievements.designs.length,
      researchCount: achievements.research.length,
      insightCount: uniqueInsights.length,
    });

    res.json({
      data: {
        achievements,
        keyInsights: uniqueInsights,
        summary,
        stats: {
          completedTasks: completedTaskCount,
          totalTasks: totalTaskCount,
          totalDeliverables: totalAchievements,
        },
      },
    });
  } catch (error) {
    logger.error('Get outcomes error', {
      projectId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to get project outcomes' });
  }
});

export default router;
