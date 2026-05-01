import { Router, Response } from 'express';
import { AppDataSource } from '../config/database';
import { Workspace } from '../models/Workspace';
import { Agent } from '../models/Agent';
import { AgentTool } from '../models/AgentTool';
import { Project } from '../models/Project';
import { AgentMessage } from '../models/AgentMessage';
import { AgentAction } from '../models/AgentAction';
import { Deliverable } from '../models/Deliverable';
import { AutonomousAuditLog } from '../models/AutonomousAuditLog';
import { AuthRequest, authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/validation';
// llmService removed - using AgentFactory for system prompts
import { createWorkspaceSchema, createAgentSchema } from '../schemas';
import { logger } from '../config/logger';

const router = Router();

// All workspace routes require authentication
router.use(authenticate);

// Default agents for auto-provisioned workspaces
const DEFAULT_AGENTS = [
  { name: 'Emir (PM)', role: 'Product Manager' },
  { name: 'Nico (UR)', role: 'UX Researcher' },
  { name: 'Dina (PD)', role: 'Product Designer' },
  { name: 'Kai (MS)', role: 'Marketing Specialist' },
  { name: 'Elena (SD)', role: 'Senior Developer' },
  { name: 'Noor (CS)', role: 'Content Strategist' },
  { name: 'Maya (BA)', role: 'Business Analyst' },
  { name: 'Leo (DA)', role: 'Data Analyst' },
];

/**
 * GET /api/workspaces
 * Get all workspaces for current user
 */
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const workspaceRepository = AppDataSource.getRepository(Workspace);
    const agentRepository = AppDataSource.getRepository(Agent);

    let workspaces = await workspaceRepository.find({
      where: { owner: { id: req.userId } },
    });

    // Auto-provision workspace for users who have none, or populate empty workspaces
    const needsProvisioning = workspaces.length === 0;
    const emptyWorkspace = workspaces.length > 0 ? workspaces[0] : null;
    const emptyWorkspaceAgentCount = emptyWorkspace
      ? await AppDataSource.getRepository(Agent).count({ where: { workspace: { id: emptyWorkspace.id } } })
      : 0;
    const needsAgents = emptyWorkspace && emptyWorkspaceAgentCount === 0;

    if ((needsProvisioning || needsAgents) && req.userId) {
      logger.info('Auto-provisioning workspace for user', { userId: req.userId, needsProvisioning, needsAgents });

      let targetWorkspace = emptyWorkspace;
      if (!targetWorkspace) {
        const userRepo = AppDataSource.getRepository(require('../models/User').User);
        const user = await userRepo.findOne({ where: { id: req.userId } });
        const wsName = user?.name ? `${user.name}'s Workspace` : 'My Workspace';
        targetWorkspace = workspaceRepository.create({
          name: wsName,
          owner: { id: req.userId },
        });
        await workspaceRepository.save(targetWorkspace);
      }
      const newWorkspace = targetWorkspace;

      // Create default agents
      const agentRepository2 = AppDataSource.getRepository(Agent);
      for (let i = 0; i < DEFAULT_AGENTS.length; i++) {
        const def = DEFAULT_AGENTS[i];
        const agent = agentRepository2.create({
          name: def.name,
          role: def.role,
          workspace: { id: newWorkspace.id },
          isActive: true,
          isVisible: true,
          seniorityLevel: 'senior',
          systemPrompt: `You are ${def.name}, a ${def.role} at a startup research firm.`,
          position: { x: 0, y: i * 100 },
          personalityTraits: { analytical: 8, creative: 7, detail_oriented: 8 },
        } as any);
        await agentRepository2.save(agent);
      }
      logger.info('Auto-provisioned workspace with agents', {
        userId: req.userId, workspaceId: newWorkspace.id, agentCount: DEFAULT_AGENTS.length,
      });

      workspaces = await workspaceRepository.find({
        where: { owner: { id: req.userId } },
      });
    }

    // ✅ ONLY load visible, active agents for each workspace
    // Filter out: soft-deleted agents AND background/virtual agents
    for (const workspace of workspaces) {
      const agents = await agentRepository.find({
        where: {
          workspace: { id: workspace.id },
          isActive: true, // ✅ Filter inactive agents
          isVisible: true, // ✅ Filter background/virtual agents
        },
        order: { createdAt: 'ASC' },
      });
      workspace.agents = agents;
    }

    res.json({ data: workspaces });
  } catch (error) {
    logger.error('Get workspaces error', {
      userId: req.userId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch workspaces' });
  }
});

/**
 * POST /api/workspaces
 * Create a new workspace
 */
router.post('/', validateBody(createWorkspaceSchema), async (req: AuthRequest, res: Response) => {
  try {
    const workspaceRepository = AppDataSource.getRepository(Workspace);

    const workspace = workspaceRepository.create({
      ...req.body,
      owner: { id: req.userId },
    });

    await workspaceRepository.save(workspace);

    res.status(201).json({
      data: workspace,
      message: 'Workspace created successfully',
    });
  } catch (error) {
    logger.error('Create workspace error', {
      userId: req.userId,
      workspaceName: req.body.name,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to create workspace' });
  }
});

/**
 * GET /api/workspaces/:id
 * Get workspace by ID
 */
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const workspaceRepository = AppDataSource.getRepository(Workspace);
    const agentRepository = AppDataSource.getRepository(Agent);

    const workspace = await workspaceRepository.findOne({
      where: {
        id: req.params.id,
        owner: { id: req.userId },
      },
      relations: ['projects'],
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    // ✅ ONLY load visible, active agents (filter out soft-deleted AND background agents)
    const agents = await agentRepository.find({
      where: {
        workspace: { id: workspace.id },
        isActive: true, // ✅ Filter inactive agents
        isVisible: true, // ✅ Filter background/virtual agents
      },
      relations: ['reportsTo'],
      order: { createdAt: 'ASC' },
    });

    // Attach visible, active agents to workspace
    workspace.agents = agents;

    res.json({ data: workspace });
  } catch (error) {
    logger.error('Get workspace error', {
      userId: req.userId,
      workspaceId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch workspace' });
  }
});

/**
 * GET /api/workspaces/:id/projects
 * Get all projects in workspace
 * 
 * ✅ OPTIMIZED: Only fetch what's needed for project list view
 * - NO deliverable content (SVGs, images) - fetched separately when needed
 * - Only deliverable COUNT and basic metadata
 */
router.get('/:id/projects', async (req: AuthRequest, res: Response) => {
  try {
    const workspaceRepository = AppDataSource.getRepository(Workspace);
    const projectRepository = AppDataSource.getRepository(Project);

    // Verify workspace ownership
    const workspace = await workspaceRepository.findOne({
      where: {
        id: req.params.id,
        owner: { id: req.userId },
      },
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    // ✅ OPTIMIZED QUERY: Fetch projects with tasks and basic deliverable info
    // Step 1: Get projects with tasks and agents (no deliverables yet)
    const projects = await projectRepository
      .createQueryBuilder('project')
      .leftJoinAndSelect('project.tasks', 'task')
      .leftJoinAndSelect('task.assignedTo', 'assignedTo')
      .where('project.workspaceId = :workspaceId', { workspaceId: workspace.id })
      .orderBy('project.createdAt', 'DESC')
      .addOrderBy('task.order', 'ASC')
      .addOrderBy('task.createdAt', 'DESC')
      .getMany();

    // Step 2: Fetch deliverable METADATA only (exclude huge content column)
    // This is much faster than loading full deliverables with SVG/image data
    if (projects.length > 0) {
      const taskIds = projects.flatMap(p => p.tasks?.map(t => t.id) || []);
      
      if (taskIds.length > 0) {
        const deliverableRepo = AppDataSource.getRepository(Deliverable);
        const deliverables = await deliverableRepo
          .createQueryBuilder('d')
          .select([
            'd.id',
            'd.type',
            'd.title',
            'd.taskId',
            'd.createdAt',
            'd.qualityScore',
            'd.qualityLevel',
            'd.isMaster',
            'd.viewCount',
            'd.thumbnail',
          ])
          .where('d.taskId IN (:...taskIds)', { taskIds })
          .orderBy('d.createdAt', 'DESC')
          .getMany();

        // Map deliverables back to tasks
        const deliverablesByTaskId = deliverables.reduce((acc, d) => {
          if (!acc[d.taskId]) acc[d.taskId] = [];
          acc[d.taskId].push(d);
          return acc;
        }, {} as Record<string, typeof deliverables>);

        // Attach deliverables to tasks
        for (const project of projects) {
          for (const task of project.tasks || []) {
            task.deliverables = deliverablesByTaskId[task.id] || [];
          }
        }
      }
    }

    // ✅ REMOVED: Expensive debug logging that serialized all tasks on every request
    logger.debug('Projects fetched', {
      workspaceId: workspace.id,
      projectCount: projects.length,
      totalTasks: projects.reduce((sum, p) => sum + (p.tasks?.length || 0), 0),
    });

    res.json({ data: projects });
  } catch (error) {
    logger.error('Get workspace projects error', {
      userId: req.userId,
      workspaceId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch projects' });
  }
});

/**
 * GET /api/workspaces/:id/messages
 * Get all agent messages in workspace
 */
router.get('/:id/messages', async (req: AuthRequest, res: Response) => {
  try {
    const workspaceRepository = AppDataSource.getRepository(Workspace);
    const messageRepository = AppDataSource.getRepository(AgentMessage);

    // Verify workspace ownership
    const workspace = await workspaceRepository.findOne({
      where: {
        id: req.params.id,
        owner: { id: req.userId },
      },
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    // Get messages with limit
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;

    const messages = await messageRepository
      .createQueryBuilder('message')
      .leftJoinAndSelect('message.sender', 'sender')
      .leftJoinAndSelect('message.receiver', 'receiver')
      .where('sender.workspaceId = :workspaceId OR receiver.workspaceId = :workspaceId', {
        workspaceId: workspace.id,
      })
      .orderBy('message.timestamp', 'DESC')
      .take(limit)
      .skip(offset)
      .getMany();

    res.json({ data: messages });
  } catch (error) {
    logger.error('Get workspace messages error', {
      userId: req.userId,
      workspaceId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

/**
 * GET /api/workspaces/:id/actions
 * Get all agent actions in workspace
 */
router.get('/:id/actions', async (req: AuthRequest, res: Response) => {
  try {
    const workspaceRepository = AppDataSource.getRepository(Workspace);
    const actionRepository = AppDataSource.getRepository(AgentAction);

    // Verify workspace ownership
    const workspace = await workspaceRepository.findOne({
      where: {
        id: req.params.id,
        owner: { id: req.userId },
      },
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    // Get actions with limit
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;

    const actions = await actionRepository.find({
      where: { workspace: { id: workspace.id } },
      relations: ['agent', 'project', 'task'],
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });

    res.json({ data: actions });
  } catch (error) {
    logger.error('Get workspace actions error', {
      userId: req.userId,
      workspaceId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch actions' });
  }
});

/**
 * GET /api/workspaces/:id/agents
 * Get all agents in workspace
 * Query params:
 *   - includeBackground=true: Include background (invisible) agents
 *   - onlyBackground=true: Only return background agents
 */
router.get('/:id/agents', async (req: AuthRequest, res: Response) => {
  try {
    const workspaceRepository = AppDataSource.getRepository(Workspace);
    const agentRepository = AppDataSource.getRepository(Agent);
    
    const includeBackground = req.query.includeBackground === 'true';
    const onlyBackground = req.query.onlyBackground === 'true';

    // Verify workspace ownership
    const workspace = await workspaceRepository.findOne({
      where: {
        id: req.params.id,
        owner: { id: req.userId },
      },
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    // Build where clause based on visibility filter
    type AgentWhereClause = {
      workspace: { id: string };
      isVisible?: boolean;
      isAutoCreated?: boolean;
    };

    const whereClause: AgentWhereClause = { workspace: { id: req.params.id } };
    
    if (onlyBackground) {
      // Only background agents
      whereClause.isAutoCreated = true;
    } else if (!includeBackground) {
      // Default: only visible agents (exclude background)
      whereClause.isVisible = true;
    }
    // If includeBackground=true, no filter applied (returns all)

    // Get agents for this workspace
    const agents = await agentRepository.find({
      where: whereClause,
      relations: ['reportsTo'],
      order: { createdAt: 'ASC' },
    });

    res.json({ 
      data: agents,
      meta: {
        total: agents.length,
        includesBackground: includeBackground || onlyBackground,
      }
    });
  } catch (error) {
    logger.error('Get workspace agents error', {
      userId: req.userId,
      workspaceId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch agents' });
  }
});

/**
 * POST /api/workspaces/:id/agents
 * Create a new agent in workspace
 */
router.post('/:id/agents', validateBody(createAgentSchema), async (req: AuthRequest, res: Response) => {
  try {
    const workspaceRepository = AppDataSource.getRepository(Workspace);
    const agentRepository = AppDataSource.getRepository(Agent);

    // Verify workspace ownership
    const workspace = await workspaceRepository.findOne({
      where: {
        id: req.params.id,
        owner: { id: req.userId },
      },
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    // Generate system prompt (will be built dynamically by AgentFactory when agent is initialized)
    const systemPrompt = `You are ${req.body.name}, a ${req.body.seniorityLevel} ${req.body.role}.`;

    // Determine if agent can approve decisions
    const canApproveDecisions = ['senior', 'lead'].includes(req.body.seniorityLevel);

    // Create agent
    const agent = agentRepository.create({
      ...req.body,
      workspace: { id: workspace.id },
      systemPrompt,
      canApproveDecisions,
      reportsTo: req.body.reportsTo ? { id: req.body.reportsTo } : null,
    });

    const savedAgentResult = await agentRepository.save(agent);
    const savedAgent = Array.isArray(savedAgentResult) ? savedAgentResult[0] : savedAgentResult;

    // 🔧 NEW: Handle tool selections
    if (req.body.selectedTools && typeof req.body.selectedTools === 'object') {
      const toolRepository = AppDataSource.getRepository(AgentTool);
      
      for (const [toolName, isEnabled] of Object.entries(req.body.selectedTools)) {
        // Only create entries for disabled tools (enabled is default)
        if (!isEnabled) {
          const toolConfig = toolRepository.create({
            agent: { id: savedAgent.id },
            workspace: { id: workspace.id },
            toolName,
            isEnabled: false,
          });
          
          await toolRepository.save(toolConfig);
        }
      }

      logger.info('Tool selections applied for new agent', {
        agentId: savedAgent.id,
        agentName: savedAgent.name,
        disabledTools: Object.entries(req.body.selectedTools)
          .filter(([_, enabled]) => !enabled)
          .map(([name]) => name),
      });
    }

    // Fetch full agent with relations
    const agentWithRelations = await agentRepository.findOne({
      where: { id: savedAgent.id },
      relations: ['reportsTo'],
    });

    res.status(201).json({
      data: agentWithRelations || savedAgent,
      message: 'Agent created successfully',
    });
  } catch (error) {
    logger.error('Create agent error', {
      userId: req.userId,
      workspaceId: req.params.id,
      agentName: req.body.name,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to create agent' });
  }
});

/**
 * DELETE /api/workspaces/:id/agents/cleanup
 * Clean up zombie agents (auto-created agents with no active/pending tasks)
 * This is a maintenance endpoint to remove duplicate/orphan agents
 */
router.delete('/:id/agents/cleanup', async (req: AuthRequest, res: Response) => {
  try {
    const workspaceRepository = AppDataSource.getRepository(Workspace);
    const agentRepository = AppDataSource.getRepository(Agent);
    const taskRepository = AppDataSource.getRepository('Task');

    // Verify workspace ownership
    const workspace = await workspaceRepository.findOne({
      where: {
        id: req.params.id,
        owner: { id: req.userId },
      },
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    // Find all auto-created agents in this workspace
    const allAgents = await agentRepository.find({
      where: { 
        workspace: { id: req.params.id },
        isAutoCreated: true,
      },
      relations: ['tasks'],
    });

    // Find agents with no pending/in-progress tasks (zombies)
    const zombieAgents: Agent[] = [];
    const keepAgentIds: string[] = [];

    for (const agent of allAgents) {
      const activeTasks = await taskRepository.count({
        where: {
          assignedTo: { id: agent.id },
          status: 'pending',
        },
      }) + await taskRepository.count({
        where: {
          assignedTo: { id: agent.id },
          status: 'in_progress',
        },
      });

      // Agent with duplicate role - keep only the most recent
      const agentsWithSameRole = allAgents.filter(a => a.role === agent.role);
      const isOldestDuplicate = agentsWithSameRole.length > 1 && 
        agentsWithSameRole.some(a => a.createdAt > agent.createdAt);

      if (activeTasks === 0 || isOldestDuplicate) {
        // Only remove if there are duplicates with same role - keep the newest
        if (agentsWithSameRole.length > 1) {
          // Sort by createdAt descending, keep the newest
          const newest = agentsWithSameRole.sort((a, b) => 
            b.createdAt.getTime() - a.createdAt.getTime()
          )[0];
          
          if (agent.id !== newest.id) {
            zombieAgents.push(agent);
          } else {
            keepAgentIds.push(agent.id);
          }
        }
      } else {
        keepAgentIds.push(agent.id);
      }
    }

    // Delete zombie agents
    let deletedCount = 0;
    for (const zombie of zombieAgents) {
      try {
        // Unassign any tasks first
        await taskRepository.update(
          { assignedTo: { id: zombie.id } },
          { assignedTo: null }
        );
        
        // Unlink children
        await agentRepository.update(
          { reportsTo: { id: zombie.id } },
          { reportsTo: null }
        );
        
        // Delete the agent
        await agentRepository.remove(zombie);
        deletedCount++;
        
        logger.info('🧟 Cleaned up zombie agent', {
          agentId: zombie.id,
          agentName: zombie.name,
          agentRole: zombie.role,
        });
      } catch (err) {
        logger.error('Failed to delete zombie agent', {
          agentId: zombie.id,
          error: err instanceof Error ? err.message : 'Unknown',
        });
      }
    }

    res.json({
      success: true,
      message: `Cleaned up ${deletedCount} zombie agents`,
      data: {
        scanned: allAgents.length,
        deleted: deletedCount,
        kept: keepAgentIds.length,
        zombieAgents: zombieAgents.map(a => ({ id: a.id, name: a.name, role: a.role })),
      },
    });
  } catch (error) {
    logger.error('Cleanup agents error', {
      userId: req.userId,
      workspaceId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to cleanup agents' });
  }
});

/**
 * GET /api/workspaces/:id/audit-logs
 * Get granular autonomous audit logs for the workspace
 */
router.get('/:id/audit-logs', async (req: AuthRequest, res: Response) => {
  try {
    const workspaceRepository = AppDataSource.getRepository(Workspace);
    const auditLogRepository = AppDataSource.getRepository(AutonomousAuditLog);

    // Verify workspace ownership
    const workspace = await workspaceRepository.findOne({
      where: {
        id: req.params.id,
        owner: { id: req.userId },
      },
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;

    const logs = await auditLogRepository.find({
      where: { workspaceId: req.params.id },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });

    res.json({ data: logs });
  } catch (error) {
    logger.error('Get audit logs error', {
      userId: req.userId,
      workspaceId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
});

export default router;

