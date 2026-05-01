import { Router, Response } from 'express';
import { In } from 'typeorm'; // ✅ Added for regenerate endpoint
import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { Workspace } from '../models/Workspace';
import { Agent } from '../models/Agent';
import { Deliverable } from '../models/Deliverable';
import { AgentAction } from '../models/AgentAction';
import { AgentMemory } from '../models/AgentMemory';
import { AutonomousTask } from '../models/AutonomousTask'; // ✅ Import at top level to avoid metadata issues
import { AuthRequest, authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/validation';
import { checkUsageLimit, checkTaskWeightLimit } from '../middleware/usageLimits';
import { agentOrchestrator } from '../services/AgentOrchestrator';
import { MasterDeliverableService } from '../services/MasterDeliverableService';
import { PDFService, PDFOrientation } from '../services/PDFService';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { queueAgentTask } from '../queue/worker';
import { createProjectSchema, createTaskSchema } from '../schemas';
import { logger } from '../config/logger';
import { validateUUID } from '../middleware/validateUUID';
import { AgentNameService } from '../services/AgentNameService';
import { CostTrackingService } from '../services/CostTrackingService';

const router = Router();
const masterDeliverableService = new MasterDeliverableService();

// All project routes require authentication
router.use(authenticate);

/**
 * POST /api/projects
 * Create a new project
 */
router.post('/', validateBody(createProjectSchema), async (req: AuthRequest, res: Response) => {
  try {
    logger.info('Creating project', {
      userId: req.userId,
      workspaceId: req.body.workspaceId,
      projectName: req.body.name,
      hasDeadline: !!req.body.deadline,
    });

    const workspaceRepository = AppDataSource.getRepository(Workspace);
    const projectRepository = AppDataSource.getRepository(Project);

    // Verify workspace ownership
    const workspace = await workspaceRepository.findOne({
      where: {
        id: req.body.workspaceId,
        owner: { id: req.userId },
      },
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    const project = projectRepository.create({
      name: req.body.name,
      description: req.body.description,
      deadline: req.body.deadline ? new Date(req.body.deadline) : null,
      workspace: { id: workspace.id },
      // Enhanced fields
      projectType: req.body.projectType || null,
      industry: req.body.industry || null,
      websiteUrl: req.body.websiteUrl || null,
      appName: req.body.appName || null,
      targetAudience: req.body.targetAudience || null,
      goals: req.body.goals || null,
      technicalContext: req.body.technicalContext || null,
      competitorsAndReferences: req.body.competitorsAndReferences || null,
      constraints: req.body.constraints || null,
      researchNeeds: req.body.researchNeeds || null,
      designRequirements: req.body.designRequirements || null,
      stage: req.body.stage || 'discovery',
      aiContext: req.body.aiContext || null,
    });

    await projectRepository.save(project);

    logger.info('Project created successfully', {
      projectId: project.id,
      projectName: project.name,
    });

    // 🚀 Auto-Start Dynamic Workflow
    try {
      const { workflowExecutionService } = await import('../services/WorkflowExecutionService');

      workflowExecutionService.startDynamicWorkflow(
        project.id,
        req.userId || '',
        project.description || ''
      ).catch(err => {
        const isCreditsError = err.message?.includes('Insufficient credits');
        if (isCreditsError) {
          logger.warn('⚠️ Auto-start skipped — insufficient credits', {
            projectId: project.id, userId: req.userId,
          });
          // Emit WebSocket so frontend can show "Buy credits to start" prompt
          if (workspace?.id) {
            emitToWorkspace(workspace.id, 'workflow:credit_required', {
              projectId: project.id,
              message: err.message,
            });
          }
        } else {
          logger.error('❌ Failed to auto-start workflow', {
            projectId: project.id, error: err,
          });
        }
      });
    } catch (err) {
      logger.error('Failed to initiate workflow auto-start', { error: err });
    }

    res.status(201).json({
      data: project,
      message: 'Project created successfully',
    });
  } catch (error) {
    logger.error('Create project error', {
      userId: req.userId,
      workspaceId: req.body.workspaceId,
      projectName: req.body.name,
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    res.status(500).json({ error: 'Failed to create project' });
  }
});

/**
 * PATCH /api/projects/:id
 * Update project
 */
router.patch('/:id', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const { name, description, deadline, status, projectType, enhancedContext } = req.body;
    const projectRepository = AppDataSource.getRepository(Project);

    // Find project and verify ownership
    const project = await projectRepository
      .createQueryBuilder('project')
      .leftJoinAndSelect('project.workspace', 'workspace')
      .leftJoinAndSelect('workspace.owner', 'owner')
      .where('project.id = :id', { id: req.params.id })
      .andWhere('owner.id = :userId', { userId: req.userId })
      .getOne();

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    // Update basic fields
    if (name !== undefined) project.name = name;
    if (description !== undefined) project.description = description;
    if (deadline !== undefined) project.deadline = deadline ? new Date(deadline) : null;
    if (status !== undefined) project.status = status;

    // ✅ FIX: Handle projectType (direct field or from enhancedContext)
    if (projectType !== undefined) {
      project.projectType = projectType;
    } else if (enhancedContext?.projectType !== undefined) {
      project.projectType = enhancedContext.projectType;
    }

    // ✅ FIX: Handle enhancedContext fields (map to direct project fields)
    if (enhancedContext) {
      if (enhancedContext.industry !== undefined) project.industry = enhancedContext.industry;
      if (enhancedContext.stage !== undefined) project.stage = enhancedContext.stage;
      if (enhancedContext.websiteUrl !== undefined) project.websiteUrl = enhancedContext.websiteUrl;
      if (enhancedContext.appName !== undefined) project.appName = enhancedContext.appName;
      if (enhancedContext.aiContext !== undefined) project.aiContext = enhancedContext.aiContext;
      
      // Handle JSONB fields
      if (enhancedContext.targetDemographics !== undefined || enhancedContext.userPersonas !== undefined || enhancedContext.successMetrics !== undefined) {
        project.targetAudience = {
          ...(project.targetAudience || {}),
          demographics: enhancedContext.targetDemographics || project.targetAudience?.demographics,
          userPersonas: enhancedContext.userPersonas ? enhancedContext.userPersonas.split('\n').filter(Boolean) : project.targetAudience?.userPersonas,
        };
      }
      
      if (enhancedContext.primaryGoal !== undefined || enhancedContext.secondaryGoals !== undefined) {
        project.goals = {
          ...(project.goals || {}),
          primary: enhancedContext.primaryGoal || project.goals?.primary,
          secondary: enhancedContext.secondaryGoals ? enhancedContext.secondaryGoals.split('\n').filter(Boolean) : project.goals?.secondary,
        };
      }
      
      if (enhancedContext.platform !== undefined || enhancedContext.techStack !== undefined) {
        project.technicalContext = {
          ...(project.technicalContext || {}),
          platform: enhancedContext.platform ? enhancedContext.platform.split(',').map((p: string) => p.trim()) : project.technicalContext?.platform,
          techStack: enhancedContext.techStack ? enhancedContext.techStack.split(',').map((t: string) => t.trim()) : project.technicalContext?.techStack,
        };
      }
      
      if (enhancedContext.competitors !== undefined || enhancedContext.differentiators !== undefined) {
        project.competitorsAndReferences = {
          ...(project.competitorsAndReferences || {}),
          competitors: enhancedContext.competitors ? enhancedContext.competitors.split('\n').filter(Boolean) : project.competitorsAndReferences?.competitors,
          differentiators: enhancedContext.differentiators || project.competitorsAndReferences?.differentiators,
        };
      }
      
      if (enhancedContext.budget !== undefined || enhancedContext.timeline !== undefined || enhancedContext.teamSize !== undefined || enhancedContext.mustHaveFeatures !== undefined) {
        project.constraints = {
          ...(project.constraints || {}),
          budget: enhancedContext.budget || project.constraints?.budget,
          timeline: enhancedContext.timeline || project.constraints?.timeline,
          teamSize: enhancedContext.teamSize || project.constraints?.teamSize,
          mustHaveFeatures: enhancedContext.mustHaveFeatures ? enhancedContext.mustHaveFeatures.split('\n').filter(Boolean) : project.constraints?.mustHaveFeatures,
        };
      }
    }

    await projectRepository.save(project);

    logger.info('Project updated successfully', {
      projectId: project.id,
      projectName: project.name,
      projectType: project.projectType,
    });

    res.json({
      data: project,
      message: 'Project updated successfully',
    });
  } catch (error) {
    logger.error('Update project error', {
      projectId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to update project' });
  }
});

/**
 * POST /api/projects/:id/agents
 * Add a new agent to the project's workspace (for preview mode node creation)
 */
router.post('/:id/agents', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const { role, taskTemplate, reportsToId, position, customTask } = req.body;
    const projectId = req.params.id;

    if (!role) {
      return res.status(400).json({ error: 'role is required' });
    }

    const projectRepository = AppDataSource.getRepository(Project);
    const agentRepository = AppDataSource.getRepository(Agent);
    const taskRepository = AppDataSource.getRepository(Task);

    // Find project and verify ownership
    const project = await projectRepository
      .createQueryBuilder('project')
      .leftJoinAndSelect('project.workspace', 'workspace')
      .leftJoinAndSelect('workspace.owner', 'owner')
      .where('project.id = :id', { id: projectId })
      .andWhere('owner.id = :userId', { userId: req.userId })
      .getOne();

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Check if ACTIVE agent with this role already exists in workspace
    // CRITICAL: Ignore inactive (deleted) agents to prevent zombie reuse
    let agent = await agentRepository.findOne({
      where: {
        workspace: { id: project.workspace.id },
        role: role,
        isActive: true, // Only find active agents
      },
      relations: ['reportsTo'] // Load reportsTo for existing agent just in case
    });

    let reportsToAgent = null;

    if (!agent) {
      // Create new agent with unique name via AgentNameService
      // Query existing agent names in this workspace to avoid duplicates
      const existingAgents = await agentRepository.find({
        where: { workspace: { id: project.workspace.id }, isActive: true },
        select: ['name'],
      });
      const existingFirstNames = existingAgents.map(a => AgentNameService.extractFirstName(a.name));
      const [assignedName] = AgentNameService.assignUniqueNames(1, existingFirstNames);
      const agentName = AgentNameService.formatAgentName(assignedName, role);
      
      const roleName = role.split('_').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const roleColors: Record<string, string> = {
        'product_manager': '#6366F1',
        'ux_researcher': '#8B5CF6',
        'ux_designer': '#EC4899',
        'business_analyst': '#14B8A6',
        'tech_lead': '#F59E0B',
        'developer': '#3B82F6',
        'qa_engineer': '#10B981',
      };
      const roleColor = roleColors[role] || '#6172F3';

      // Find reportsTo agent if provided
      if (reportsToId) {
        logger.info('🔍 [Backend] Finding parent agent', { reportsToId });
        reportsToAgent = await agentRepository.findOne({
          where: { id: reportsToId, workspace: { id: project.workspace.id } }
        });
        
        if (!reportsToAgent) {
            logger.warn('⚠️ [Backend] Parent agent not found or not in workspace', { reportsToId });
        } else {
            logger.info('✅ [Backend] Found parent agent', { parentName: reportsToAgent.name, parentId: reportsToAgent.id });
        }
      } else {
        logger.info('ℹ️ [Backend] No reportsToId provided for new agent');
      }

      agent = agentRepository.create({
        name: agentName,
        role: role,
        workspace: project.workspace,
        color: roleColor,
        seniorityLevel: 'senior',
        position: position ? { x: position.x, y: position.y, rotation: 0 } : { x: 200, y: 200, rotation: 0 },
        personalityTraits: {
          communicationStyle: 'friendly',
          decisionMaking: 'collaborative',
          workStyle: 'thorough',
        },
        systemPrompt: `You are a ${roleName} helping with product development.`,
        reportsTo: reportsToAgent || undefined,
      });
      await agentRepository.save(agent);
      logger.info('🤖 Created new agent for project', { agentId: agent.id, role, projectId, reportsTo: reportsToAgent?.id });
    } else {
        // If agent exists, use its reportsTo for response
        if (agent.reportsTo) {
            reportsToAgent = agent.reportsTo;
        }
    }

    // Generate contextual task for this agent
    let taskTitle = taskTemplate?.title || `${agent.name} Task`;
    let taskDescription = taskTemplate?.description || `Task assigned to ${agent.name}`;
    let toolHint = taskTemplate?.toolHint;

    // If no custom task template, generate one dynamically
    if (!taskTemplate?.title) {
      try {
        const { DeepSeekClient } = await import('../services/DeepSeekClient');
        const projectDescription = project.description || project.name;
        
        const taskPrompt = `You are a product development AI. Generate a specific task for an agent.

PROJECT: "${projectDescription}"
AGENT ROLE: ${agent.name} (${role})
${customTask ? `
USER INSTRUCTIONS: ${customTask}
` : ''}
Based on the project context${customTask ? ' and user instructions' : ''}, generate ONE specific task this agent should work on.

Respond with JSON only:
{
  "title": "short task title (max 50 chars)",
  "description": "detailed task description explaining what needs to be done",
  "toolHint": "suggested tool name like 'create_wireframe', 'conduct_ai_interview', 'research_competitors', etc."
}`;

        const response = await DeepSeekClient.createChatCompletion({
          messages: [
            { role: 'system', content: 'You are a task generation AI. Always respond with valid JSON only.' },
            { role: 'user', content: taskPrompt },
          ],
          temperature: 0.5,
          max_tokens: 300,
          response_format: { type: 'json_object' },
          // 💰 Cost tracking
          workspaceId: project.workspace.id,
          userId: req.userId,
        });

        const generated = JSON.parse(response.content);
        taskTitle = generated.title || taskTitle;
        taskDescription = generated.description || taskDescription;
        toolHint = generated.toolHint || toolHint;
        
        logger.info('🧠 AI generated contextual task for new agent', { taskTitle, role });
      } catch (error: any) {
        logger.warn('⚠️ Failed to generate dynamic task, using defaults', { error: error.message });
      }
    }

    // Create task for the agent
    const task = taskRepository.create({
      title: taskTitle,
      description: taskDescription,
      status: 'pending' as const,
      priority: 'medium',
      project: project,
      assignedTo: agent,
      requiredTool: toolHint,
    });
    await taskRepository.save(task);
    logger.info('📋 Created task for new agent', { taskId: task.id, title: taskTitle });

    // Emit WebSocket event
    emitToWorkspace(project.workspace.id, 'agent:created', {
      projectId,
      agent: { 
        id: agent.id, 
        name: agent.name, 
        role: agent.role, 
        color: agent.color,
        position: agent.position,
        reportsTo: reportsToAgent ? { id: reportsToAgent.id, name: reportsToAgent.name } : null
      },
      task: { id: task.id, title: task.title, description: task.description },
    });

    return res.status(201).json({
      success: true,
      agent: {
        id: agent.id,
        name: agent.name,
        role: agent.role,
        color: agent.color,
        position: agent.position,
        reportsTo: reportsToAgent ? { id: reportsToAgent.id, name: reportsToAgent.name } : null,
      },
      task: {
        id: task.id,
        title: task.title,
        description: task.description,
      },
    });
  } catch (error) {
    logger.error('Create agent error', {
      projectId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return res.status(500).json({ error: 'Failed to create agent' });
  }
});

/**
 * DELETE /api/projects/:id/agents/:agentId
 * Delete an agent from the project (preview mode)
 */
router.delete('/:id/agents/:agentId', validateUUID('id', 'agentId'), async (req: AuthRequest, res: Response) => {
  try {
    const { id: projectId, agentId } = req.params;
    const agentRepository = AppDataSource.getRepository(Agent);
    const taskRepository = AppDataSource.getRepository(Task);

    // Verify project ownership
    const projectRepository = AppDataSource.getRepository(Project);
    const project = await projectRepository.findOne({
      where: { id: projectId },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!project) return res.status(404).json({ error: 'Project not found' });
    if (project.workspace.owner.id !== req.userId) return res.status(403).json({ error: 'Unauthorized' });

    // Find agent
    const agent = await agentRepository.findOne({
      where: { id: agentId, workspace: { id: project.workspace.id } },
    });

    if (!agent) return res.status(404).json({ error: 'Agent not found' });

    // Unassign tasks
    await taskRepository.update({ assignedTo: { id: agentId } }, { assignedTo: null });

    // Unlink children (avoid FK violation)
    await agentRepository.update({ reportsTo: { id: agentId } }, { reportsTo: null });

    // Delete agent_actions (foreign key dependency)
    await AppDataSource.createQueryBuilder()
      .delete()
      .from('agent_actions')
      .where('"agentId" = :agentId', { agentId })
      .execute();

    // Delete agent
    await agentRepository.remove(agent);

    // 🔄 Remove agent's node from active workflow execution
    const executionRepo = AppDataSource.getRepository('WorkflowExecution');
    const activeExecutions = await executionRepo.find({
      where: { projectId, status: In(['pending', 'running', 'paused']) }
    });

    for (const execution of activeExecutions) {
      const execData = execution as any;
      // Remove node with this agent's ID
      const updatedNodes = (execData.nodes || []).filter((n: any) => n.id !== agentId);
      // Remove edges connected to this node
      const updatedEdges = (execData.edges || []).filter(
        (e: any) => e.source !== agentId && e.target !== agentId
      );
      // Update nodeStates - remove this agent's state
      const updatedNodeStates = { ...execData.nodeStates };
      delete updatedNodeStates[agentId];

      await executionRepo.update(execData.id, {
        nodes: updatedNodes,
        edges: updatedEdges,
        nodeStates: updatedNodeStates,
        stats: {
          ...execData.stats,
          totalNodes: updatedNodes.length,
        },
      });

      logger.info('🔄 Removed agent node from workflow', { 
        agentId, 
        executionId: execData.id,
        remainingNodes: updatedNodes.length 
      });
    }

    logger.info('🗑️ Deleted agent', { agentId, projectId });
    
    // Emit event
    emitToWorkspace(project.workspace.id, 'agent:deleted', { agentId, projectId });

    res.json({ success: true, message: 'Agent deleted' });
  } catch (error) {
    logger.error('Delete agent error', { error: error instanceof Error ? error.message : 'Unknown' });
    res.status(500).json({ error: 'Failed to delete agent' });
  }
});

/**
 * DELETE /api/projects/:id
 * Delete project and all related entities (tasks, deliverables, etc.)
 */
router.delete('/:id', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  const queryRunner = AppDataSource.createQueryRunner();
  await queryRunner.connect();
  await queryRunner.startTransaction();

  try {
    const projectRepository = queryRunner.manager.getRepository(Project);
    const taskRepository = queryRunner.manager.getRepository(Task);

    // Find project and verify ownership
    const project = await projectRepository
      .createQueryBuilder('project')
      .leftJoinAndSelect('project.workspace', 'workspace')
      .leftJoinAndSelect('workspace.owner', 'owner')
      .where('project.id = :id', { id: req.params.id })
      .andWhere('owner.id = :userId', { userId: req.userId })
      .getOne();

    if (!project) {
      await queryRunner.rollbackTransaction();
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const projectId = project.id;
    const workspaceId = project.workspace.id;

    // Get all tasks (including subtasks) for this project
    const tasks = await taskRepository.find({
      where: { project: { id: projectId } },
      select: ['id', 'status'],
    });

    const taskIds = tasks.map(t => t.id);
    logger.info('Deleting project with tasks', { projectId, taskCount: taskIds.length });

    // Force stop any running tasks first
    const { agentOrchestrator } = await import('../services/AgentOrchestrator');
    for (const task of tasks) {
      if (task.status === 'in_progress' || task.status === 'pending') {
        try {
          await agentOrchestrator.forceStopTask(task.id);
        } catch (err) {
          logger.warn('Failed to stop task during project delete', { taskId: task.id, error: err });
        }
      }
    }

    // Delete related entities in correct order (foreign key constraints)
    if (taskIds.length > 0) {
      // Delete delivery packages
      await queryRunner.manager
        .createQueryBuilder()
        .delete()
        .from('task_delivery_packages')
        .where('"taskId" IN (:...taskIds)', { taskIds })
        .execute();

      // Delete deliverables
      await queryRunner.manager
        .createQueryBuilder()
        .delete()
        .from('deliverables')
        .where('"taskId" IN (:...taskIds)', { taskIds })
        .execute();



      // Delete research sources
      await queryRunner.manager
        .createQueryBuilder()
        .delete()
        .from('research_sources')
        .where('"taskId" IN (:...taskIds)', { taskIds })
        .execute();

      // Delete agent actions
      await queryRunner.manager
        .createQueryBuilder()
        .delete()
        .from('agent_actions')
        .where('"taskId" IN (:...taskIds)', { taskIds })
        .execute();

      // Delete agent memories related to tasks
      await queryRunner.manager
        .createQueryBuilder()
        .delete()
        .from('agent_memories')
        .where('"sourceTaskId" IN (:...taskIds)', { taskIds })
        .execute();

      // Delete autonomous tasks
      await queryRunner.manager
        .createQueryBuilder()
        .delete()
        .from('autonomous_tasks')
        .where('"projectId" = :projectId', { projectId })
        .execute();

      // 🧹 CLEANUP PROJECT-LEVEL AGENT ACTIONS (Not just task-level)
      await queryRunner.manager
        .createQueryBuilder()
        .delete()
        .from('agent_actions')
        .where('"projectId" = :projectId', { projectId })
        .execute();

      // 🧹 CLEANUP LINKED API LOGS
      // We manually SET NULL or DELETE because TypeORM cascade isn't always reliable with QueryBuilder deletions
      await queryRunner.manager
        .createQueryBuilder()
        .delete() // Or update to set NULL, but for project deletion, cleaning logs is fine for privacy/space
        .from('api_usage_logs')
        .where('"task_id" IN (:...taskIds)', { taskIds })
        .execute();

      // 🧹 CLEANUP PROJECT-LEVEL MEMORIES
      await queryRunner.manager
        .createQueryBuilder()
        .delete()
        .from('agent_memories')
        .where('"sourceProjectId" = :projectId', { projectId })
        .execute();

      // 🧹 CLEANUP WIREFRAMES (FK constraint violation fix)
      await queryRunner.manager
        .createQueryBuilder()
        .delete()
        .from('wireframes')
        .where('"projectId" = :projectId', { projectId })
        .execute();

      // 🧹 CLEANUP UI DESIGNS (FK constraint violation fix)
      await queryRunner.manager
        .createQueryBuilder()
        .delete()
        .from('ui_designs')
        .where('"projectId" = :projectId', { projectId })
        .execute();

      // Delete all tasks for this project
      await taskRepository
        .createQueryBuilder()
        .delete()
        .where('"projectId" = :projectId', { projectId })
        .execute();
    }

    // Delete the project itself
    await projectRepository.remove(project);

    // Check if this was the last project in the workspace
    // Note: Since we just deleted one, we count current projects
    const remainingProjectsCount = await projectRepository.count({
      where: { workspace: { id: workspaceId } }
    });

    // If no projects remain, clean up auto-created agents
    if (remainingProjectsCount === 0) {
      logger.info('🧹 Last project deleted, cleaning up auto-created agents', { workspaceId });
      
      // Find all auto-created agents to delete
      const autoAgents = await queryRunner.manager.find(Agent, {
        where: { 
            workspace: { id: workspaceId },
            isAutoCreated: true 
        },
        select: ['id']
      });
      
      const autoAgentIds = autoAgents.map(a => a.id);
      
      if (autoAgentIds.length > 0) {
          logger.info('Found auto-created agents to delete', { count: autoAgentIds.length });
          
          // 1. Unlink ANY agent that reports to these agents
          await queryRunner.manager
            .createQueryBuilder()
            .update(Agent)
            .set({ reportsTo: null })
            .where('"reportsToId" IN (:...ids)', { ids: autoAgentIds })
            .execute();
          
          // 2. Delete agent_actions for these agents (foreign key dependency)
          await queryRunner.manager
            .createQueryBuilder()
            .delete()
            .from('agent_actions')
            .where('"agentId" IN (:...ids)', { ids: autoAgentIds })
            .execute();
            
          // 3. Delete the agents
          await queryRunner.manager.delete(Agent, autoAgentIds);
      }
    }

    await queryRunner.commitTransaction();

    logger.info('Project deleted successfully', {
      projectId,
      taskCount: taskIds.length,
    });

    // Emit WebSocket event
    emitToWorkspace(workspaceId, 'project_deleted', { projectId });

    res.json({
      message: 'Project deleted successfully',
    });
  } catch (error) {
    await queryRunner.rollbackTransaction();
    logger.error('Delete project error', {
      projectId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    return res.status(500).json({ error: 'Failed to delete project' });
  } finally {
    await queryRunner.release();
  }
});

/**
 * GET /api/projects/:id
 * Get project by ID
 */
router.get('/:id', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const projectRepository = AppDataSource.getRepository(Project);

    const project = await projectRepository
      .createQueryBuilder('project')
      .leftJoinAndSelect('project.workspace', 'workspace')
      .leftJoinAndSelect('workspace.owner', 'owner')
      .leftJoinAndSelect('project.tasks', 'task')
      .leftJoinAndSelect('task.assignedTo', 'assignedTo')
      .where('project.id = :id', { id: req.params.id })
      .orderBy('task.createdAt', 'DESC')
      .getOne();

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    // Verify ownership
    if (project.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    res.json({ data: project });
  } catch (error) {
    logger.error('Get project error', {
      userId: req.userId,
      projectId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch project' });
  }
});

/**
 * GET /api/projects/tasks/:taskId
 * Get single task details
 */
router.get('/tasks/:taskId', validateUUID('taskId'), async (req: AuthRequest, res: Response) => {
  try {
    const taskRepository = AppDataSource.getRepository(Task);
    const task = await taskRepository.findOne({
      where: { id: req.params.taskId },
      relations: ['project', 'project.workspace', 'project.workspace.owner'],
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    // Verify ownership
    if (task.project.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    res.json({ data: task });
  } catch (error) {
    logger.error('Get task error', {
      userId: req.userId,
      taskId: req.params.taskId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch task' });
  }
});

/**
 * POST /api/projects/:id/tasks
 * Create a task in project
 */
router.post(
  '/:id/tasks',
  validateUUID('id'),
  validateBody(createTaskSchema),
  checkUsageLimit('task'), // Check task count limit
  checkTaskWeightLimit,    // 💰 NEW: Check task weight limit
  async (req: AuthRequest, res: Response) => {
  // ✅ START TRANSACTION: Protect task creation + subtask generation
  const queryRunner = AppDataSource.createQueryRunner();
  await queryRunner.connect();
  await queryRunner.startTransaction();

  try {
    const projectRepository = queryRunner.manager.getRepository(Project);
    const taskRepository = queryRunner.manager.getRepository(Task);
    const agentRepository = queryRunner.manager.getRepository(Agent);

    // Verify project ownership
    const project = await projectRepository.findOne({
      where: { id: req.params.id },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!project) {
      await queryRunner.rollbackTransaction();
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    if (project.workspace.owner.id !== req.userId) {
      await queryRunner.rollbackTransaction();
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // 💰 CREDIT CHECK: Verify user has enough credits before creating task
    const { CreditService } = await import('../services/CreditService');
    const userId = project.workspace.owner.id;

    // Estimate credits needed based on task title/description
    const taskType = req.body.title?.toLowerCase().includes('competitor') ? 'competitorAnalysis'
      : req.body.title?.toLowerCase().includes('interview') ? 'interview'
      : req.body.title?.toLowerCase().includes('survey') ? 'survey'
      : req.body.title?.toLowerCase().includes('persona') ? 'persona'
      : req.body.title?.toLowerCase().includes('journey') ? 'journeyMap'
      : 'interview'; // Default to interview cost

    const creditEstimate = await CreditService.estimateTaskCredits(taskType, userId);

    if (!creditEstimate.hasEnoughCredits) {
      await queryRunner.rollbackTransaction();
      logger.warn('💰 Insufficient credits for task creation', {
        userId,
        required: creditEstimate.estimatedCredits,
        available: creditEstimate.currentBalance,
        taskTitle: req.body.title,
      });
      res.status(402).json({ 
        error: 'Insufficient credits',
        message: `You need approximately ${creditEstimate.estimatedCredits} credits to run this task. Current balance: ${creditEstimate.currentBalance.toFixed(1)}`,
        code: 'INSUFFICIENT_CREDITS',
        details: {
          required: creditEstimate.estimatedCredits,
          available: creditEstimate.currentBalance,
        }
      });
      return;
    }

    const task = taskRepository.create({
      title: req.body.title,
      description: req.body.description,
      priority: req.body.priority,
      deadline: req.body.deadline ? new Date(req.body.deadline) : null,
      project: { id: project.id },
      assignedTo: req.body.assignedToId ? { id: req.body.assignedToId } : null,
      autoPlanning: req.body.autoPlanning !== undefined ? req.body.autoPlanning : true, // By default enabled
      progress: 0,
      // 💰 NEW: Save estimated weight from middleware
      estimatedWeight: (req as any).estimatedTaskWeight || null,
    });

    await taskRepository.save(task);
    
    // ✅ FIX: Reload task with full relations for AgentOrchestrator
    // Reassign to task variable for consistency in rest of code
    const reloadedTask = await taskRepository.findOne({
      where: { id: task.id },
      relations: [
        'project', 
        'project.workspace', 
        'project.workspace.owner', 
        'assignedTo'
      ],
    });
    
    if (!reloadedTask) {
      res.status(500).json({ error: 'Failed to load task after creation' });
      return;
    }
    
    // Replace task with fully loaded version
    Object.assign(task, reloadedTask);
    
    logger.info('✅ Task created with estimated weight', {
      taskId: task.id,
      taskTitle: task.title,
      estimatedWeight: task.estimatedWeight,
      weightWarning: (req as any).weightWarning,
    });

    // If assigned to agent, create agent instance and process task
    let assignedAgent: Agent | null = null;
    if (req.body.assignedToId) {
      assignedAgent = await agentRepository.findOne({
        where: { id: req.body.assignedToId },
        relations: ['reportsTo'],
      });

      if (assignedAgent) {
        // 🎯 AUTO-PLANNING: Generate task plan if enabled
        if (task.autoPlanning && !task.isPlanGenerated) {
          logger.info('🎯 Auto-planning enabled, analyzing task type', {
            taskId: task.id,
            taskTitle: task.title,
            agentId: assignedAgent.id,
          });

          try {
            const { TaskPlanningService } = await import('../services/TaskPlanningService');
            // ToolPipelineService is used by AgentOrchestrator, not directly here
            
            // ✅ NEW: AI-powered task analysis (dynamic, not hardcoded!)
            const taskAnalysis = await TaskPlanningService.analyzeTaskRequirements(task);
            
            logger.info('🧠 Task analysis result', {
              taskId: task.id,
              executionMode: taskAnalysis.executionMode,
              requiredTools: taskAnalysis.requiredTools,
              needsSubtasks: taskAnalysis.needsSubtasks,
            });

            // Store analysis results on task for later use
            task.requiredTool = taskAnalysis.requiredTools[0] || null; // Primary tool
            
            // 🚀 QUICK VALIDATION OVERRIDE: Skip subtasks for 'validate' template (User Request)
            // This forces the "Quick Validation" template to use only analyze_competitors without decomposition
            const templateMatch = task.description?.match(/Template:\s*(\w+)/i);
            const taskTemplate = templateMatch ? templateMatch[1].toLowerCase() : null;
            
            if (taskTemplate === 'validate') {
              logger.info('⚡ Quick Validation template detected - forcing single tool mode', {
                taskId: task.id,
                taskTitle: task.title,
                template: taskTemplate,
                originalTools: taskAnalysis.requiredTools,
                forcedTool: 'analyze_competitors',
              });
              
              // Override AI analysis to force single tool
              taskAnalysis.executionMode = 'single_tool';
              taskAnalysis.needsSubtasks = false;
              taskAnalysis.requiredTools = ['analyze_competitors'];
              task.requiredTool = 'analyze_competitors';
            }
            
            // ✅ ALWAYS CREATE SUBTASKS for tasks with 2+ tools
            // This ensures users can see progress and individual deliverables
            const shouldCreateSubtasks = taskAnalysis.executionMode === 'subtasks' || 
                                         taskAnalysis.needsSubtasks ||
                                         (taskAnalysis.requiredTools && taskAnalysis.requiredTools.length >= 2);
            
            if (shouldCreateSubtasks && taskAnalysis.requiredTools && taskAnalysis.requiredTools.length >= 2) {
              logger.info('📋 Creating subtasks for multi-tool task', {
                taskId: task.id,
                taskTitle: task.title,
                executionMode: taskAnalysis.executionMode,
                toolCount: taskAnalysis.requiredTools.length,
                tools: taskAnalysis.requiredTools,
              });
              
              const plan = await TaskPlanningService.generatePlan(task, assignedAgent);
              // ✅ FIX: Pass transaction manager to createSubTasks
              const subtasks = await TaskPlanningService.createSubTasks(task, assignedAgent, plan, queryRunner.manager);

              // Broadcast plan created
              emitToWorkspace(project.workspace.id, 'task_plan_created', {
                taskId: task.id,
                agentId: assignedAgent.id,
                subtaskCount: subtasks.length,
                subtasks: subtasks.map(st => ({
                  id: st.id,
                  title: st.title,
                  description: st.description,
                  priority: st.priority,
                  status: st.status,
                })),
                reasoning: plan.reasoning,
              });

              logger.info('✅ Subtasks created successfully', {
                taskId: task.id,
                subtaskCount: subtasks.length,
                tools: taskAnalysis.requiredTools,
              });
            } else if (taskAnalysis.requiredTools && taskAnalysis.requiredTools.length === 1) {
              logger.info('🎯 Single tool task - standard execution', {
                taskId: task.id,
                taskTitle: task.title,
                tool: taskAnalysis.requiredTools[0] || 'auto-detect',
              });
              
              // ✅ Mark as plan generated (so we don't try again)
              task.isPlanGenerated = true;
              await taskRepository.save(task);
            } else {
              // No specific tools detected, let agent figure it out
              logger.info('🔧 No specific tools detected - agent will auto-select', {
                taskId: task.id,
                taskTitle: task.title,
              });
              task.isPlanGenerated = true;
              await taskRepository.save(task);
            }
          } catch (error) {
            logger.error('❌ Failed to generate task plan', {
              taskId: task.id,
              error: error instanceof Error ? error.message : 'Unknown error',
            });
            // Don't fail the task creation if planning fails
            // Just log the error and continue
          }
        }

        // Update task status
        task.status = 'in_progress';
        await taskRepository.save(task);

        // Broadcast task assignment
        emitToWorkspace(project.workspace.id, 'task_update', {
          taskId: task.id,
          agentId: assignedAgent.id,
          status: 'in_progress',
        });
      }
    }

    const savedTask = await taskRepository.findOne({
      where: { id: task.id },
      relations: ['assignedTo'],
    });

    // ✅ COMMIT TRANSACTION: Everything succeeded
    await queryRunner.commitTransaction();

    // ✅ FIX: Execute orchestrator AFTER transaction commits
    if (assignedAgent) {
      // Store IDs before async execution
      const taskIdForAsync = task.id;
      const workspaceIdForAsync = project.workspace.id;
      const agentIdForAsync = assignedAgent.id;
      const projectIdForAsync = project.id;

      // Process task AFTER transaction commits (using IIFE)
      (async () => {
      // ✅ Use normal repository after transaction commit
      const normalTaskRepo = AppDataSource.getRepository(Task);
      
      try {
        // ✅ Wait a bit to ensure transaction is fully committed
        await new Promise(resolve => setTimeout(resolve, 100));
        
        const reloadedTask = await normalTaskRepo.findOne({
          where: { id: taskIdForAsync },
          relations: [
            'project', 
            'project.workspace', 
            'project.workspace.owner',
            'assignedTo'
          ]
        });

        if (!reloadedTask) {
          logger.error('Failed to reload task for orchestrator', { 
            taskId: taskIdForAsync,
            error: 'Task not found after transaction commit' 
          });
          return;
        }

        await agentOrchestrator.runTask(agentIdForAsync, reloadedTask);
        
        // Check if this task has subtasks
        const subtasks = await normalTaskRepo.find({
          where: { parentTaskId: taskIdForAsync },
          order: { order: 'ASC' }, // ✅ FIX: Order by `order` field for correct sequencing
          relations: [
            'project', 
            'project.workspace', 
            'project.workspace.owner',
            'assignedTo'
          ]
        });

        if (subtasks.length > 0) {
          logger.info(`🔄 Main task completed, queueing ${subtasks.length} subtasks for background execution`, {
            taskId: taskIdForAsync,
            subtaskCount: subtasks.length,
            projectId: projectIdForAsync || reloadedTask.project?.id,
          });

          // ✅ BACKGROUND QUEUE: Queue all subtasks for reliable background execution
          // This ensures subtasks complete even if user leaves the page
          for (let i = 0; i < subtasks.length; i++) {
            const subtask = subtasks[i];
            const subtaskAgentId = subtask.assignedTo?.id || agentIdForAsync;
            
            logger.info(`📤 Queuing subtask [${i + 1}/${subtasks.length}]: ${subtask.title}`, {
              subtaskId: subtask.id,
              subtaskIndex: i + 1,
              totalSubtasks: subtasks.length,
              agentId: subtaskAgentId,
            });

            // Queue subtask for background processing
            await queueAgentTask({
              agentId: subtaskAgentId,
              taskId: subtask.id,
              task: subtask,
              workspaceId: workspaceIdForAsync,
              projectId: projectIdForAsync || reloadedTask.project?.id,
            });

            // Emit that subtask is queued/pending
            emitToWorkspace(workspaceIdForAsync, 'task_update', {
              taskId: subtask.id,
              parentTaskId: taskIdForAsync,
              status: 'pending',
              message: 'Queued for processing',
            });
          }

          logger.info(`✅ All ${subtasks.length} subtasks queued for background processing`, {
            taskId: taskIdForAsync,
            subtaskCount: subtasks.length,
          });

          // ✅ NOTE: Parent task completion is now handled by the worker
          // when the last subtask completes (see queue/worker.ts)

        } else {
          // No subtasks, just complete the main task
          reloadedTask.result = 'Task completed successfully';
          reloadedTask.status = 'completed';
          reloadedTask.completedAt = new Date();
          await normalTaskRepo.save(reloadedTask);

          emitToWorkspace(workspaceIdForAsync, 'task_completed', {
            taskId: taskIdForAsync,
            agentId: agentIdForAsync,
            result: reloadedTask.result,
          });
        }
      } catch (asyncError) {
        logger.error('Task processing error', {
          taskId: taskIdForAsync,
          agentId: agentIdForAsync,
          error: asyncError instanceof Error ? asyncError.message : 'Unknown error',
        });
        
        // Reload task to update status
        try {
          const errorTask = await normalTaskRepo.findOne({
            where: { id: taskIdForAsync },
            relations: ['project', 'project.workspace'],
          });
          
          if (errorTask) {
            errorTask.status = 'blocked';
            errorTask.result = `Error: ${asyncError instanceof Error ? asyncError.message : 'Unknown error'}`;
            await normalTaskRepo.save(errorTask);
            
            emitToWorkspace(workspaceIdForAsync, 'task_update', {
              taskId: taskIdForAsync,
              status: 'blocked',
              error: asyncError instanceof Error ? asyncError.message : 'Unknown error',
            });
          }
        } catch (reloadError) {
          logger.error('Failed to reload task for error handling', {
            taskId: taskIdForAsync,
            error: reloadError instanceof Error ? reloadError.message : 'Unknown error',
          });
        }
      }
      })(); // IIFE - executes after transaction commits
    }

    res.status(201).json({
      data: savedTask,
      message: 'Task created successfully',
    });
  } catch (error) {
    // ✅ ROLLBACK on error
    await queryRunner.rollbackTransaction();
    
    logger.error('Create task error - transaction rolled back', {
      userId: req.userId,
      projectId: req.params.id,
      taskTitle: req.body.title,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to create task' });
  } finally {
    // ✅ RELEASE connection
    await queryRunner.release();
  }
});



/**
 * DELETE /api/projects/tasks/:taskId
 * Delete task (and its subtasks/deliverables)
 * 🛑 NOW INCLUDES FORCE STOP FOR RUNNING TASKS
 */
router.delete('/tasks/:taskId', validateUUID('taskId'), async (req: AuthRequest, res: Response) => {
  const { taskId } = req.params;
  const queryRunner = AppDataSource.createQueryRunner();

  await queryRunner.connect();
  await queryRunner.startTransaction();

  try {
    const taskRepository = queryRunner.manager.getRepository(Task);
    const deliverableRepository = queryRunner.manager.getRepository(Deliverable);
    const agentActionRepository = queryRunner.manager.getRepository(AgentAction);
    const agentMemoryRepository = queryRunner.manager.getRepository(AgentMemory);
    const autonomousTaskRepository = queryRunner.manager.getRepository(AutonomousTask); // ✅ Now imported at top

    const task = await taskRepository.findOne({
      where: { id: taskId },
      relations: ['project', 'project.workspace', 'project.workspace.owner'],
    });

    if (!task) {
      await queryRunner.rollbackTransaction();
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    if (task.project.workspace.owner.id !== req.userId) {
      await queryRunner.rollbackTransaction();
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const workspaceId = task.project.workspace.id;
    const projectId = task.project.id;

    // ✅ FIX: Force stop running task BEFORE deleting from database
    // Always mark as cancelled, even if status is not 'in_progress' (might be starting)
    logger.info('🛑 Marking task as cancelled before delete', { taskId, currentStatus: task.status });
      try {
        const { agentOrchestrator } = await import('../services/AgentOrchestrator');
        await agentOrchestrator.forceStopTask(taskId);
        logger.info('✅ Task force stopped successfully', { taskId });
      } catch (stopError) {
        logger.warn('⚠️ Failed to force stop task, continuing with delete', {
          taskId,
          error: stopError instanceof Error ? stopError.message : 'Unknown',
        });
      // Still mark as cancelled in cancellation set even if forceStopTask fails
      const { AgentOrchestrator } = await import('../services/AgentOrchestrator');
      AgentOrchestrator.cancelledTasks.add(taskId);
        // Continue with delete even if force stop fails
    }

    const subtasks = await taskRepository.find({
      where: { parentTaskId: taskId },
      select: ['id'],
    });

    const taskIds = [task.id, ...subtasks.map((subtask) => subtask.id)];

    // ✅ NEW: Delete autonomous tasks that reference these tasks
    if (taskIds.length > 0) {
      const deletedAutonomousTasks = await autonomousTaskRepository
        .createQueryBuilder()
        .delete()
        .where('"executedTaskId" IN (:...taskIds)', { taskIds })
        .execute();
      
      if (deletedAutonomousTasks.affected && deletedAutonomousTasks.affected > 0) {
        logger.info('🗑️ Deleted autonomous tasks linked to task', {
          taskId,
          autonomousTasksDeleted: deletedAutonomousTasks.affected,
        });
      }
    }

    // Delete agent_memories first (foreign key dependency)
    if (taskIds.length > 0) {
      await agentMemoryRepository
        .createQueryBuilder()
        .delete()
        .where('"sourceTaskId" IN (:...taskIds)', { taskIds })
        .execute();
    }

    // Delete agent_actions (foreign key dependency)
    if (taskIds.length > 0) {
      await agentActionRepository
        .createQueryBuilder()
        .delete()
        .where('"taskId" IN (:...taskIds)', { taskIds })
        .execute();
    }

    // 🔥 FIX: Explicitly delete delivery packages (in case DB cascade fails)
    if (taskIds.length > 0) {
      const deliveryPackageRepository = AppDataSource.getRepository('TaskDeliveryPackage'); // Use string name to avoid circular import if needed
      await deliveryPackageRepository
        .createQueryBuilder()
        .delete()
        .where('"taskId" IN (:...taskIds)', { taskIds })
        .execute();
    }

    // Delete deliverables
    if (taskIds.length > 0) {
      await deliverableRepository
        .createQueryBuilder()
        .delete()
        .where('"taskId" IN (:...taskIds)', { taskIds })
        .execute();
    }

    // Delete subtasks
    if (subtasks.length > 0) {
      await taskRepository
        .createQueryBuilder()
        .delete()
        .where('"parentTaskId" = :taskId', { taskId })
        .execute();
    }

    // Delete main task
    await taskRepository
      .createQueryBuilder()
      .delete()
      .where('id = :taskId', { taskId })
      .execute();

    await queryRunner.commitTransaction();

    logger.info('Task deleted successfully', {
      taskId,
      projectId,
      subtaskCount: subtasks.length,
    });

    emitToWorkspace(workspaceId, 'task_deleted', {
      taskId,
      projectId,
    });

    res.json({ message: 'Task deleted successfully' });
  } catch (error) {
    await queryRunner.rollbackTransaction();

    logger.error('Delete task error', {
      taskId,
      userId: req.userId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    res.status(500).json({ error: 'Failed to delete task' });
  } finally {
    await queryRunner.release();
  }
});

/**
 * PATCH /api/tasks/:taskId
 * Update task status (and trigger agent if status is in_progress)
 */
router.patch('/tasks/:taskId', validateUUID('taskId'), validateBody(createTaskSchema.partial()), async (req: AuthRequest, res: Response) => {
  try {
    const taskRepository = AppDataSource.getRepository(Task);

    // Find task with project and workspace relations
    const task = await taskRepository.findOne({
      where: { id: req.params.taskId },
      relations: ['project', 'project.workspace', 'project.workspace.owner', 'assignedTo', 'assignedTo.reportsTo'],
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    // Verify ownership
    if (task.project.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    const oldStatus = task.status;
    const newStatus = req.body.status;

    // 🚨 CRITICAL: Check if trying to manually complete a task that requires approval
    if (newStatus === 'completed' && oldStatus !== 'completed' && task.assignedTo) {
      const AgentConnection = AppDataSource.getRepository(require('../models/AgentConnection').AgentConnection);
      const ApprovalRequest = AppDataSource.getRepository(require('../models/ApprovalRequest').ApprovalRequest);
      
      // Check if agent has force approval connections
      const forceApprovalConnections = await AgentConnection.count({
        where: {
          fromAgent: { id: task.assignedTo.id },
          connectionType: 'approval',
          approvalMode: 'force',
          isActive: true,
        },
      });
      
      if (forceApprovalConnections > 0) {
        // Check if there are approved approval requests for this task
        const approvedRequests = await ApprovalRequest.count({
          where: {
            task: { id: task.id },
            status: 'approved',
          },
        });
        
        if (approvedRequests === 0) {
          res.status(400).json({ 
            error: 'Cannot complete task manually',
            message: `${task.assignedTo.name} has a FORCE approval connection and must request approval before completing this task. The task can only be completed after approval is granted.`,
          });
          return;
        }
      }
    }

    // Update task
    if (newStatus) task.status = newStatus;
    if (req.body.priority) task.priority = req.body.priority;
    if (req.body.assignedToId !== undefined) {
      task.assignedTo = req.body.assignedToId ? { id: req.body.assignedToId } as Agent : null;
    }

    // ✅ RESTART LOGIC: If restarting a completed task, reset all subtasks to pending
    if (newStatus === 'in_progress' && oldStatus === 'completed') {
      const subtasksToReset = await taskRepository.find({
        where: { parentTask: { id: task.id } },
        relations: ['deliverables'],
      });

      if (subtasksToReset.length > 0) {
        logger.info('🔄 Restarting task: Resetting all subtasks to pending', {
          taskId: task.id,
          taskTitle: task.title,
          subtaskCount: subtasksToReset.length,
        });

        // ✅ FIX: Delete all subtask deliverables before resetting
        const deliverableRepository = AppDataSource.getRepository(
          (await import('../models/Deliverable')).Deliverable
        );
        
        let totalDeliverablesDeleted = 0;
        for (const subtask of subtasksToReset) {
          if (subtask.deliverables && subtask.deliverables.length > 0) {
            totalDeliverablesDeleted += subtask.deliverables.length;
            await deliverableRepository.remove(subtask.deliverables);
            logger.info('🗑️ Deleted subtask deliverables', {
              subtaskId: subtask.id,
              subtaskTitle: subtask.title,
              deliverableCount: subtask.deliverables.length,
            });
          }
          
          // Reset subtask status
          subtask.status = 'pending';
          subtask.result = null;
          subtask.completedAt = null;
          await taskRepository.save(subtask);

          // Emit WebSocket event for each subtask reset
          emitToWorkspace(task.project.workspace.id, 'task_update', {
            taskId: subtask.id,
            parentTaskId: task.id,
            status: 'pending',
          });
        }

        // ✅ FIX: Delete master deliverable (comprehensive report)
        const masterDeliverableToDelete = await deliverableRepository.findOne({
          where: { taskId: task.id, isMaster: true },
        });
        
        if (masterDeliverableToDelete) {
          await deliverableRepository.remove(masterDeliverableToDelete);
          logger.info('🗑️ Deleted master deliverable (comprehensive report)', {
            taskId: task.id,
            masterDeliverableId: masterDeliverableToDelete.id,
          });
          totalDeliverablesDeleted++;
        }

        logger.info('✅ All subtasks reset to pending and deliverables deleted', {
          taskId: task.id,
          subtaskCount: subtasksToReset.length,
          deliverablesDeleted: totalDeliverablesDeleted,
        });
      }
    }

    await taskRepository.save(task);

    // If status changed to 'in_progress' and task has an agent, trigger processing
    if (newStatus === 'in_progress' && oldStatus !== 'in_progress' && task.assignedTo) {
      logger.info('Manually triggering agent for task', {
        taskId: task.id,
        agentId: task.assignedTo.id,
      });

      // Broadcast status change
      emitToWorkspace(task.project.workspace.id, 'task_update', {
        taskId: task.id,
        agentId: task.assignedTo.id,
        status: 'in_progress',
      });

      // 🎯 Check if task has subtasks
      const subtasks = await taskRepository.find({
        where: { parentTask: { id: task.id } },
        order: { order: 'ASC' }, // ✅ FIX: Order by `order` field for correct sequencing
        relations: [
          'assignedTo', 
          'project', 
          'project.workspace',
          'project.workspace.owner',  // ✅ Added for weight tracking
        ],
      });

      // If task has subtasks, execute them sequentially first
      if (subtasks.length > 0) {
        logger.info('🎯 Task has subtasks, executing them first', {
          taskId: task.id,
          subtaskCount: subtasks.length,
        });

        // Execute subtasks sequentially
        (async () => {
          try {
            const subtaskResults: string[] = [];

            for (let i = 0; i < subtasks.length; i++) {
              const subtask = subtasks[i];
              logger.info(`📌 Executing subtask [${i + 1}/${subtasks.length}]: ${subtask.title}`, {
                subtaskId: subtask.id,
                subtaskIndex: i + 1,
                totalSubtasks: subtasks.length,
                parentTaskId: task.id,
              });

              // 🔥 FIX: Reload subtask with full relations (including project.workspace) for trackingContext
              const subtaskWithRelations = await taskRepository.findOne({
                where: { id: subtask.id },
                relations: ['assignedTo', 'project', 'project.workspace', 'parentTask'],
              });

              if (!subtaskWithRelations) {
                throw new Error(`Subtask ${subtask.id} not found`);
              }

              // Update subtask status to in_progress
              subtaskWithRelations.status = 'in_progress';
              await taskRepository.save(subtaskWithRelations);

              emitToWorkspace(task.project.workspace.id, 'task_update', {
                taskId: subtaskWithRelations.id,
                parentTaskId: task.id, // 🔗 Include parent task ID for frontend filtering
                status: 'in_progress',
              });

              try {
                // Execute subtask with assigned agent (or fallback to parent task's agent)
                const subtaskAgentId = subtaskWithRelations.assignedTo?.id || task.assignedTo!.id;
                await agentOrchestrator.runTask(subtaskAgentId, subtaskWithRelations);
                
                // ✅ FIX: Reload subtask from database after runTask (status may have been updated)
                const reloadedSubtask = await taskRepository.findOne({
                  where: { id: subtask.id },
                  relations: ['assignedTo'],
                });

                if (!reloadedSubtask) {
                  throw new Error(`Subtask ${subtask.id} not found after execution`);
                }

                // If runTask didn't complete the subtask, mark it as completed manually
                if (reloadedSubtask.status !== 'completed') {
                  reloadedSubtask.status = 'completed';
                  reloadedSubtask.completedAt = new Date();
                  await taskRepository.save(reloadedSubtask);
                  logger.warn(`⚠️ Manually marked subtask as completed (was: ${reloadedSubtask.status})`, {
                    subtaskId: reloadedSubtask.id,
                    previousStatus: reloadedSubtask.status,
                  });
                }

                subtaskResults.push(`**${reloadedSubtask.title}**: ${reloadedSubtask.result || 'Completed'}`);

                logger.info(`✅ Subtask [${i + 1}/${subtasks.length}] completed: ${reloadedSubtask.title}`, {
                  subtaskId: reloadedSubtask.id,
                  subtaskIndex: i + 1,
                  totalSubtasks: subtasks.length,
                  status: reloadedSubtask.status,
                });

                // ✅ Update master deliverable after each subtask
                try {
                  const masterDeliverable = await masterDeliverableService.createOrUpdateMasterDeliverable(task.id);
                  logger.info('📦 Master deliverable updated', {
                    masterDeliverableId: masterDeliverable.id,
                    parentTaskId: task.id,
                  });
                } catch (masterError) {
                  logger.warn('⚠️ Failed to update master deliverable', {
                    error: masterError instanceof Error ? masterError.message : 'Unknown error',
                    parentTaskId: task.id,
                  });
                }

                emitToWorkspace(task.project.workspace.id, 'task_completed', {
                  taskId: reloadedSubtask.id,
                  parentTaskId: task.id, // 🔗 Include parent task ID for frontend filtering
                  status: 'completed', // Add status to event
                  result: reloadedSubtask.result,
                });
              } catch (error) {
                logger.error(`❌ Subtask [${i + 1}/${subtasks.length}] failed: ${subtask.title}`, {
                  subtaskId: subtask.id,
                  subtaskIndex: i + 1,
                  totalSubtasks: subtasks.length,
                  error: error instanceof Error ? error.message : 'Unknown error',
                  stack: error instanceof Error ? error.stack : undefined,
                });
                subtask.status = 'blocked';
                subtask.result = `Error: ${error instanceof Error ? error.message : 'Unknown error'}`;
                await taskRepository.save(subtask); // 💾 SAVE blocked subtask
                subtaskResults.push(`**${subtask.title}**: FAILED - ${subtask.result}`);

                emitToWorkspace(task.project.workspace.id, 'task_update', {
                  taskId: subtask.id,
                  parentTaskId: task.id, // 🔗 Include parent task ID for frontend filtering
                  status: 'blocked',
                  error: error instanceof Error ? error.message : 'Unknown error',
                });
              }
            }

            // After all subtasks, complete the main task
            task.result = `# Task Completed with Subtasks\n\n${subtaskResults.join('\n\n')}`;
            task.status = 'completed';
            task.completedAt = new Date();
            await taskRepository.save(task);

            emitToWorkspace(task.project.workspace.id, 'task_completed', {
              taskId: task.id,
              result: task.result,
            });

            logger.info('✅ Main task completed with all subtasks', {
              taskId: task.id,
              subtaskCount: subtasks.length,
            });
          } catch (error) {
            logger.error('Task with subtasks processing error', {
              taskId: task.id,
              error: error instanceof Error ? error.message : 'Unknown error',
            });
            task.status = 'blocked';
            await taskRepository.save(task);
          }
        })();

        // Return early, subtask execution is async
        const updatedTask = await taskRepository.findOne({
          where: { id: task.id },
          relations: ['assignedTo'],
        });

        res.json({
          data: updatedTask,
          message: 'Task updated and subtasks are being executed',
        });
        return;
      }

      // No subtasks, process main task directly
      agentOrchestrator.runTask(task.assignedTo.id, task).then(async (agentResult) => {
        // Save the actual AI-generated result
        const output = agentResult?.output || agentResult;
        task.result = typeof output === 'string' ? output : JSON.stringify(output, null, 2);
        
        // ✅ APPROVAL LOGIC REMOVED - Agents work independently
        // Simply check if deliverables were created
        const Deliverable = AppDataSource.getRepository(require('../models/Deliverable').Deliverable);
        const deliverableCount = await Deliverable.count({
          where: { task: { id: task.id } }
        });
        
        // If no deliverables created, mark as blocked
        if (deliverableCount === 0) {
          logger.warn('⚠️ Task completed without deliverables', {
            taskId: task.id,
            taskTitle: task.title,
            agentId: task.assignedTo?.id,
            agentName: task.assignedTo?.name,
            instruction: 'Agent should use professional tools to create deliverables'
          });
          
          task.status = 'blocked';
          task.result = 'BLOCKED: No deliverables created. Agent should use professional tools.';
          await taskRepository.save(task);
          return;
        }

        // No approval checks - directly mark as completed
          task.status = 'completed';
          task.completedAt = new Date();
        
          await taskRepository.save(task);
        
        logger.info('Task completed successfully', {
            taskId: task.id,
          agentId: task.assignedTo?.id,
          });
          
          emitToWorkspace(task.project.workspace.id, 'task_completed', {
            taskId: task.id,
          agentId: task.assignedTo?.id,
            result: task.result,
          });
      }).catch(async (err: Error) => {
        logger.error('Task processing error', {
          taskId: task.id,
          agentId: task.assignedTo?.id,
          error: err.message,
          stack: err.stack,
        });
        task.status = 'blocked';
        task.result = `Error: ${err.message}`;
        await taskRepository.save(task);

        // 📡 Emit WebSocket event for blocked task
        emitToWorkspace(task.project.workspace.id, 'task_update', {
          taskId: task.id,
          status: 'blocked',
          error: err.message,
        });
      });
    }

    // Reload task with relations
    const updatedTask = await taskRepository.findOne({
      where: { id: task.id },
      relations: ['assignedTo'],
    });

    res.json({
      data: updatedTask,
      message: 'Task updated successfully',
    });
  } catch (error) {
    logger.error('Update task error', {
      userId: req.userId,
      taskId: req.params.taskId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to update task' });
  }
});

/**
 * GET /api/projects/:id/tasks
 * Get all tasks for a project
 */
router.get('/:id/tasks', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const projectRepository = AppDataSource.getRepository(Project);
    const taskRepository = AppDataSource.getRepository(Task);

    // Verify project ownership
    const project = await projectRepository.findOne({
      where: { id: req.params.id },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    if (project.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    const tasks = await taskRepository.find({
      where: { project: { id: req.params.id } },
      relations: ['assignedTo'],
      order: { createdAt: 'DESC' },
    });

    res.json({ data: tasks });
  } catch (error) {
    logger.error('Get tasks error', {
      userId: req.userId,
      projectId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

/**
 * POST /api/projects/tasks/:taskId/regenerate-master-deliverable
 * Force regenerate master deliverable for a parent task
 */
router.post('/tasks/:taskId/regenerate-master-deliverable', validateUUID('taskId'), async (req: AuthRequest, res: Response) => {
  let masterRegenHoldTxnId: string | undefined;
  let MasterRegenCreditService: any;

  try {
    const taskRepository = AppDataSource.getRepository(Task);
    const deliverableRepository = AppDataSource.getRepository(Deliverable);

    // Get the task and verify ownership
    const task = await taskRepository.findOne({
      where: { id: req.params.taskId },
      relations: ['project', 'project.workspace', 'project.workspace.owner'],
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    if (task.project.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // 💰 CREDIT CHECK: Verify user has enough credits before master regen
    const { CreditService: CS } = await import('../services/CreditService');
    MasterRegenCreditService = CS;
    const userId = task.project.workspace.owner.id;

    const creditEstimate = await CS.estimateTaskCredits('comprehensive_report', userId);

    if (!creditEstimate.hasEnoughCredits) {
      logger.warn('💰 Insufficient credits for master deliverable regeneration', {
        taskId: task.id, userId,
        required: creditEstimate.estimatedCredits,
        available: creditEstimate.currentBalance,
      });
      res.status(402).json({
        error: 'Insufficient credits',
        message: `You need ${creditEstimate.estimatedCredits} credits to regenerate this deliverable, but you only have ${Math.floor(creditEstimate.currentBalance)} credits.`,
        required: creditEstimate.estimatedCredits,
        available: creditEstimate.currentBalance,
      });
      return;
    }

    // Hold credits before regeneration
    const holdResult = await CS.holdCredits({
      userId,
      amount: creditEstimate.estimatedCredits,
      reason: `Regenerate master deliverable: ${task.title}`,
      taskId: task.id,
    });

    masterRegenHoldTxnId = holdResult.transactionId;

    if (!holdResult.success) {
      res.status(402).json({
        error: 'Insufficient credits',
        message: holdResult.error || 'Could not reserve credits for regeneration.',
      });
      return;
    }

    // Delete ALL deliverables for this task (including subtasks)
    const subtasks = await taskRepository.find({
      where: { parentTaskId: task.id },
    });

    const allTaskIds = [task.id, ...subtasks.map(st => st.id)];

    await deliverableRepository.delete({
      taskId: In(allTaskIds),
    });

    logger.info('🗑️ Deleted ALL deliverables (master + subtasks)', {
      taskId: task.id,
      taskTitle: task.title,
      subtaskCount: subtasks.length,
      totalTasksAffected: allTaskIds.length,
    });

    // Regenerate master deliverable (will pull from subtasks)
    const masterDeliverable = await masterDeliverableService.createOrUpdateMasterDeliverable(task.id);

    // 💰 Release held credits (regeneration succeeded)
    if (masterRegenHoldTxnId) {
      await MasterRegenCreditService.releaseCredits(masterRegenHoldTxnId);
    }

    logger.info('✅ Master deliverable regenerated', {
      masterDeliverableId: masterDeliverable.id,
      parentTaskId: task.id,
    });

    // Emit WebSocket event
    emitToWorkspace(task.project.workspace.id, 'deliverable_created', {
      deliverableId: masterDeliverable.id,
      taskId: task.id,
      isMaster: true,
    });

    res.json({
      message: 'Master deliverable regenerated successfully',
      data: masterDeliverable
    });
  } catch (error) {
    // 💰 Refund held credits on failure
    if (masterRegenHoldTxnId && MasterRegenCreditService) {
      try {
        await MasterRegenCreditService.refundCredits(masterRegenHoldTxnId, 'Master deliverable regeneration failed');
      } catch (refundErr) {
        logger.error('💰 Failed to refund master regen credits', { error: refundErr });
      }
    }
    logger.error('Regenerate master deliverable error', {
      userId: req.userId,
      taskId: req.params.taskId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to regenerate master deliverable' });
  }
});

/**
 * POST /api/projects/deliverables/:deliverableId/export-pdf
 * Export deliverable as PDF with portrait/landscape orientation
 */
router.post('/deliverables/:deliverableId/export-pdf', validateUUID('deliverableId'), async (req: AuthRequest, res: Response) => {
  try {
    const { deliverableId } = req.params;
    const { orientation = 'portrait' } = req.body as { orientation?: PDFOrientation };

    logger.info('📄 Exporting deliverable as PDF', {
      userId: req.userId,
      deliverableId,
      orientation,
    });

    // ✅ Validate orientation
    if (orientation !== 'portrait' && orientation !== 'landscape') {
      res.status(400).json({ 
        error: 'Invalid orientation', 
        details: 'Orientation must be "portrait" or "landscape"' 
      });
      return;
    }

    const deliverableRepository = AppDataSource.getRepository(Deliverable);

    // ✅ Find deliverable and verify access
    const deliverable = await deliverableRepository.findOne({
      where: { id: deliverableId },
      relations: ['task', 'task.project', 'task.project.workspace', 'task.project.workspace.owner'],
    });

    if (!deliverable) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }

    // ✅ Verify user has access to this deliverable
    if (deliverable.task?.project?.workspace?.owner?.id !== req.userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // ✅ Get HTML content from deliverable
    let htmlContent: string | null = null;

    // Priority 1: formats.html (for master deliverables & interviews)
    if (deliverable.content?.formats?.html && typeof deliverable.content.formats.html === 'string') {
      htmlContent = deliverable.content.formats.html;
    }
    // Priority 2: formats.svg (for journey maps)
    else if (deliverable.content?.formats?.svg && typeof deliverable.content.formats.svg === 'string') {
      // Wrap SVG in HTML for PDF generation
      htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
          <style>
            body { margin: 0; padding: 20px; background: white; }
            svg { max-width: 100%; height: auto; }
          </style>
        </head>
        <body>
          ${deliverable.content.formats.svg}
        </body>
        </html>
      `;
    }

    if (!htmlContent) {
      res.status(400).json({ 
        error: 'No exportable content', 
        details: 'This deliverable does not have HTML or SVG content to export' 
      });
      return;
    }

    // 🎨 Generate PDF
    const pdfBuffer = await PDFService.generateDeliverablePDF(htmlContent, orientation);

    // ✅ Set response headers for PDF download
    const filename = `${deliverable.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${orientation}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);

    logger.info('✅ PDF exported successfully', {
      deliverableId,
      orientation,
      fileSize: pdfBuffer.length,
      filename,
    });

    res.send(pdfBuffer);
  } catch (error) {
    logger.error('❌ PDF export failed', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      deliverableId: req.params.deliverableId,
    });
    res.status(500).json({ error: 'Failed to export PDF' });
  }
});

/**
 * ✨ NEW: POST /api/projects/tasks/:taskId/human-input
 * Submit human input during task execution (inline review)
 */
router.post('/tasks/:taskId/human-input', validateUUID('taskId'), async (req: AuthRequest, res: Response) => {
  try {
    const { taskId } = req.params;
    const { requestId, response, selectedChoice } = req.body;

    if (!requestId || !response) {
      res.status(400).json({ error: 'Missing required fields: requestId, response' });
      return;
    }

    const taskRepository = AppDataSource.getRepository(Task);
    const task = await taskRepository.findOne({
      where: { id: taskId },
      relations: ['project', 'project.workspace', 'project.workspace.owner'],
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    if (task.project.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Store the human input in task metadata
    task.result = {
      ...(task.result || {}),
      humanInputs: [
        ...((task.result as any)?.humanInputs || []),
        {
          requestId,
          response,
          selectedChoice,
          timestamp: new Date().toISOString(),
        }
      ],
    };

    await taskRepository.save(task);

    // Emit WebSocket event so the agent can continue
    const { WebSocketService } = await import('../websocket/WebSocketService');
    WebSocketService.emitHumanInputReceived(task.project.workspace.id, {
      taskId,
      requestId,
      response,
    });

    logger.info('✅ Human input received', {
      taskId,
      requestId,
      responseLength: response.length,
      hasSelectedChoice: !!selectedChoice,
    });

    res.json({
      data: { success: true },
      message: 'Human input received',
    });
  } catch (error) {
    logger.error('❌ Human input error', {
      taskId: req.params.taskId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to process human input' });
  }
});

/**
 * ✨ POST /api/projects/tasks/:taskId/run
 * Run a single task with AI agent (includes human comment if provided)
 */
router.post('/tasks/:taskId/run', validateUUID('taskId'), async (req: AuthRequest, res: Response) => {
  try {
    const { taskId } = req.params;
    
    const taskRepository = AppDataSource.getRepository(Task);
    const task = await taskRepository.findOne({
      where: { id: taskId },
      relations: ['project', 'project.workspace', 'project.workspace.owner', 'assignedTo'],
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    if (task.project.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    if (task.status === 'in_progress') {
      res.status(400).json({ error: 'Task is already running' });
      return;
    }

    // Update task status
    task.status = 'in_progress';
    await taskRepository.save(task);

    // Get the assigned agent or find default research agent
    const agentRepository = AppDataSource.getRepository(Agent);
    let agent = task.assignedTo;
    
    if (!agent) {
      // Find a suitable agent from the workspace
      agent = await agentRepository.findOne({
        where: { workspace: { id: task.project.workspace.id } },
      });
    }

    if (!agent) {
      res.status(400).json({ error: 'No agent available to run this task' });
      return;
    }

    // Emit WebSocket event
    emitToWorkspace(task.project.workspace.id, 'task_update', {
      taskId: task.id,
      status: 'in_progress',
      agentId: agent.id,
      message: 'Task started',
    });

    logger.info('🚀 Running single task', {
      taskId: task.id,
      taskTitle: task.title,
      agentId: agent.id,
      hasHumanComment: !!(task as any).humanComment,
    });

    // Build context with human comment if available
    const humanComment = (task as any).humanComment;
    if (humanComment) {
      logger.info('📝 Including human comment in task context', {
        taskId: task.id,
        commentPreview: humanComment.substring(0, 100),
      });
      
      // Append human comment to task description for AI context
      task.description = `${task.description || ''}\n\n--- Human Review Note ---\n${humanComment}`;
    }

    // Run task with agent (async, don't wait)
    agentOrchestrator.runTask(agent.id, task).catch(err => {
      logger.error('Task execution error', {
        taskId: task.id,
        error: err instanceof Error ? err.message : 'Unknown',
      });
    });

    res.json({
      data: { taskId: task.id, status: 'in_progress' },
      message: 'Task started successfully',
    });
  } catch (error) {
    logger.error('❌ Run task error', {
      taskId: req.params.taskId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to run task' });
  }
});

/**
 * ✨ POST /api/projects/tasks/:taskId/stop
 * Stop a running task
 */
router.post('/tasks/:taskId/stop', validateUUID('taskId'), async (req: AuthRequest, res: Response) => {
  try {
    const { taskId } = req.params;
    
    const taskRepository = AppDataSource.getRepository(Task);
    const task = await taskRepository.findOne({
      where: { id: taskId },
      relations: ['project', 'project.workspace', 'project.workspace.owner'],
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    if (task.project.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    if (task.status !== 'in_progress') {
      res.status(400).json({ error: 'Task is not running' });
      return;
    }

    // Force stop the task using agent orchestrator
    try {
      await agentOrchestrator.forceStopTask(taskId);
    } catch (stopErr) {
      logger.warn('Force stop warning (task may have already stopped)', {
        taskId,
        error: stopErr instanceof Error ? stopErr.message : 'Unknown',
      });
    }

    // Update task status to pending (can be restarted)
    task.status = 'pending';
    await taskRepository.save(task);

    // Emit WebSocket event
    emitToWorkspace(task.project.workspace.id, 'task_update', {
      taskId: task.id,
      status: 'pending',
      message: 'Task stopped by user',
    });

    logger.info('⏹️ Task stopped', {
      taskId: task.id,
      taskTitle: task.title,
    });

    res.json({
      data: { taskId: task.id, status: 'pending' },
      message: 'Task stopped successfully',
    });
  } catch (error) {
    logger.error('❌ Stop task error', {
      taskId: req.params.taskId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to stop task' });
  }
});

/**
 * ✨ POST /api/projects/tasks/:taskId/comment
 * Save a human review comment on a task
 */
router.post('/tasks/:taskId/comment', validateUUID('taskId'), async (req: AuthRequest, res: Response) => {
  try {
    const { taskId } = req.params;
    const { comment } = req.body;

    if (!comment || typeof comment !== 'string') {
      res.status(400).json({ error: 'Comment is required' });
      return;
    }

    const taskRepository = AppDataSource.getRepository(Task);
    const task = await taskRepository.findOne({
      where: { id: taskId },
      relations: ['project', 'project.workspace', 'project.workspace.owner'],
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    if (task.project.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Store comment in task result (JSONB field)
    const existingResult = typeof task.result === 'object' ? task.result : {};
    task.result = {
      ...existingResult,
      humanComment: comment,
      humanCommentAt: new Date().toISOString(),
      humanCommentBy: req.userId,
    };

    await taskRepository.save(task);

    // Emit WebSocket event
    emitToWorkspace(task.project.workspace.id, 'task_comment_saved', {
      taskId: task.id,
      comment,
      timestamp: new Date().toISOString(),
    });

    logger.info('💬 Human comment saved', {
      taskId: task.id,
      commentLength: comment.length,
      userId: req.userId,
    });

    res.json({
      data: { taskId: task.id, comment },
      message: 'Comment saved successfully',
    });
  } catch (error) {
    logger.error('❌ Save comment error', {
      taskId: req.params.taskId,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to save comment' });
  }
});

/**
 * GET /api/projects/:id/command-center
 * 🎮 COMMAND CENTER - Comprehensive project status dashboard
 * Returns: health score, active operations, gaps, Upcoming actions
 */
router.get('/:id/command-center', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const projectId = req.params.id;
    const projectRepository = AppDataSource.getRepository(Project);
    const taskRepository = AppDataSource.getRepository(Task);
    const deliverableRepository = AppDataSource.getRepository(Deliverable);
    const agentRepository = AppDataSource.getRepository(Agent);

    // Fetch project with workspace
    const project = await projectRepository.findOne({
      where: { id: projectId },
      relations: ['workspace'],
    });

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Verify ownership
    if (project.workspace.ownerId !== req.userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Fetch all tasks for this project
    const tasks = await taskRepository.find({
      where: { project: { id: projectId } },
      relations: ['assignedTo'],
      order: { createdAt: 'DESC' },
    });

    // Fetch all deliverables
    const deliverables = await deliverableRepository.find({
      where: { taskId: In(tasks.map(t => t.id)) },
      select: ['id', 'type', 'title', 'qualityScore', 'createdAt', 'taskId'],
    });

    // Fetch agents
    const agents = await agentRepository.find({
      where: { workspace: { id: project.workspace.id }, isActive: true },
    });

    // === Calculate Health Score ===
    const completedTasks = tasks.filter(t => t.status === 'completed');
    const inProgressTasks = tasks.filter(t => t.status === 'in_progress');
    const pendingTasks = tasks.filter(t => t.status === 'pending');
    const blockedTasks = tasks.filter(t => t.status === 'blocked' || t.status === 'cancelled');

    const avgQuality = deliverables.length > 0
      ? deliverables.reduce((sum, d) => sum + (d.qualityScore || 70), 0) / deliverables.length
      : 0;

    const taskCompletionRate = tasks.length > 0 ? (completedTasks.length / tasks.length) * 100 : 0;
    const healthScore = Math.round((taskCompletionRate * 0.6) + (avgQuality * 0.4));

    // === Active Operations ===
    const activeOperations = inProgressTasks.map(task => ({
      id: task.id,
      title: task.title,
      status: task.status,
      agent: task.assignedTo ? {
        id: task.assignedTo.id,
        name: task.assignedTo.name,
        role: task.assignedTo.role,
      } : null,
      startedAt: task.updatedAt,
    }));

    // === Gap Detection (basic) ===
    const deliverableTypes = new Set(deliverables.map(d => d.type));
    const possibleGaps: string[] = [];

    if (!deliverableTypes.has('wireframe') && project.projectType !== 'research_only') {
      possibleGaps.push('No wireframes created yet');
    }
    if (deliverables.length === 0 && tasks.length > 0) {
      possibleGaps.push('No deliverables created yet');
    }
    if (deliverables.length < 3 && tasks.length > 5) {
      possibleGaps.push('Low deliverable output compared to tasks');
    }
    if (blockedTasks.length > 0) {
      possibleGaps.push(`${blockedTasks.length} blocked/cancelled task(s) need attention`);
    }

    // === Upcoming actions ===
    const upcomingActions = pendingTasks.slice(0, 5).map(task => ({
      id: task.id,
      title: task.title,
      type: task.requiredTool || 'general',
      priority: task.priority || 'medium',
    }));

    // === Autonomous Status ===
    const autonomousStatus = {
      enabled: project.workspace.autonomousModeActive || false,
      phase: project.workspace.autonomousPhase || 'idle',
      lastCycleAt: project.workspace.autonomousConfig?.lastCycleAt || null,
      nextCycleAt: project.workspace.autonomousConfig?.nextCycleAt || null,
      cycleInterval: project.workspace.autonomousConfig?.cycleInterval || 2,
    };

    // === Budget Status ===
    const maxCostPerDay = project.workspace.autonomousConfig?.safetyLimits?.maxCostPerDay || 10;
    let budgetStatus = {
      dailyCost: 0,
      limit: maxCostPerDay,
      remaining: maxCostPerDay,
      percentage: 0,
    };
    
    try {
      const dailyCostResult = await CostTrackingService.getDailyCost(project.workspace.id);
      const spent = dailyCostResult?.totalCost || 0;
      budgetStatus = {
        dailyCost: Math.round(spent * 100) / 100,
        limit: maxCostPerDay,
        remaining: Math.round((maxCostPerDay - spent) * 100) / 100,
        percentage: Math.round((spent / maxCostPerDay) * 100),
      };
    } catch (e) {
      logger.warn('Failed to get budget status', { error: e });
    }

    // === Add severity to gaps ===
    const gapsWithSeverity = possibleGaps.map(gap => ({
      message: gap,
      severity: gap.includes('blocked') || gap.includes('cancelled') ? 'high' 
        : gap.includes('No deliverables') ? 'high'
        : gap.includes('Low deliverable') ? 'medium'
        : 'low',
    }));

    // === Build Response ===
    const commandCenter = {
      project: {
        id: project.id,
        name: project.name,
        description: project.description,
        isAutonomous: project.isAutonomous,
        createdAt: project.createdAt,
        workspaceId: project.workspace.id,
      },
      missionControl: {
        healthScore,
        taskCompletionRate: Math.round(taskCompletionRate),
        avgDeliverableQuality: Math.round(avgQuality),
        totalTasks: tasks.length,
        completedTasks: completedTasks.length,
        inProgressTasks: inProgressTasks.length,
        pendingTasks: pendingTasks.length,
        failedTasks: blockedTasks.length,
        totalDeliverables: deliverables.length,
        totalAgents: agents.length,
      },
      autonomousStatus,
      budgetStatus,
      activeOperations,
      gaps: gapsWithSeverity,
      upcomingActions,
      recentDeliverables: deliverables.slice(0, 5).map(d => ({
        id: d.id,
        type: d.type,
        title: d.title,
        quality: d.qualityScore,
        createdAt: d.createdAt,
      })),
    };

    logger.info('🎮 Command Center data fetched', {
      projectId,
      healthScore,
      activeOps: activeOperations.length,
      gaps: possibleGaps.length,
    });

    res.json({ data: commandCenter });
  } catch (error) {
    logger.error('❌ Command Center error', {
      projectId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to fetch command center data' });
  }
});

/**
 * GET /api/projects/:id/knowledge
 * Get accumulated project insights (knowledge base)
 */
router.get('/:id/knowledge', validateUUID('id'), authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { AppDataSource } = await import('../config/database');
    const { ProjectInsight } = await import('../models/ProjectInsight');

    const insightRepo = AppDataSource.getRepository(ProjectInsight);
    const insights = await insightRepo.find({
      where: { projectId: id },
      order: { createdAt: 'DESC' },
    });

    // Group by toolName
    const grouped: Record<string, typeof insights> = {};
    for (const insight of insights) {
      if (!grouped[insight.toolName]) {
        grouped[insight.toolName] = [];
      }
      grouped[insight.toolName].push(insight);
    }

    // Get tool coverage
    const toolNames = Object.keys(grouped);
    const lastUpdated = insights.length > 0 ? insights[0].createdAt : null;

    res.json({
      data: {
        insights,
        grouped,
        summary: {
          totalInsights: insights.length,
          toolCoverage: toolNames,
          lastUpdated,
        },
      },
    });
  } catch (error) {
    const { logger } = await import('../config/logger');
    logger.error('❌ Failed to get project knowledge', {
      projectId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    res.status(500).json({ error: 'Failed to get project knowledge' });
  }
});

export default router;

