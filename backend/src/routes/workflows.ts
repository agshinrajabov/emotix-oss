import express from 'express';
import { AppDataSource } from '../config/database';
import { WorkflowTemplate } from '../models/WorkflowTemplate';
import { WorkflowExecution } from '../models/WorkflowExecution';
import { Project } from '../models/Project';
import { Agent } from '../models/Agent';
import { workflowExecutionService } from '../services/WorkflowExecutionService';
import { authenticate } from '../middleware/auth';
import { logger } from '../config/logger';
import { CreditService } from '../services/CreditService';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// ============================================
// WORKFLOW TEMPLATES
// ============================================

/**
 * GET /api/workflows/templates
 * Get all workflow templates (global + workspace)
 */
router.get('/templates', async (req: any, res) => {
  try {
    const workspaceId = req.query.workspaceId;
    
    const templateRepo = AppDataSource.getRepository(WorkflowTemplate);
    
    const templates = await templateRepo.find({
      where: [
        { workspaceId: null, isActive: true }, // Global templates
        ...(workspaceId ? [{ workspaceId, isActive: true }] : []), // Workspace templates
      ],
      order: { usageCount: 'DESC' },
    });

    res.json(templates);
  } catch (error) {
    logger.error('Failed to fetch workflow templates', { error });
    res.status(500).json({ error: 'Failed to fetch templates' });
  }
});

/**
 * GET /api/workflows/templates/:id
 * Get a specific template
 */
router.get('/templates/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const templateRepo = AppDataSource.getRepository(WorkflowTemplate);
    const template = await templateRepo.findOne({ where: { id } });

    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }

    return res.json(template);
  } catch (error) {
    logger.error('Failed to fetch workflow template', { error });
    return res.status(500).json({ error: 'Failed to fetch template' });
  }
});

/**
 * POST /api/workflows/templates
 * Create a new workflow template
 */
router.post('/templates', async (req: any, res) => {
  try {
    const { name, description, nodes, edges, category, workspaceId } = req.body;

    if (!name || !nodes || !edges) {
      return res.status(400).json({ error: 'Name, nodes, and edges are required' });
    }

    const templateRepo = AppDataSource.getRepository(WorkflowTemplate);
    
    const template = templateRepo.create({
      name,
      description,
      nodes,
      edges,
      category,
      workspaceId,
      isDefault: false,
    });

    await templateRepo.save(template);

    logger.info('Created workflow template', { templateId: template.id, name });
    return res.status(201).json(template);
  } catch (error) {
    logger.error('Failed to create workflow template', { error });
    return res.status(500).json({ error: 'Failed to create template' });
  }
});

/**
 * PUT /api/workflows/templates/:id
 * Update a workflow template
 */
router.put('/templates/:id', async (req: any, res) => {
  try {
    const { id } = req.params;
    const { name, description, nodes, edges, category, isActive } = req.body;

    const templateRepo = AppDataSource.getRepository(WorkflowTemplate);
    const template = await templateRepo.findOne({ where: { id } });

    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }

    // Don't allow editing default templates
    if (template.isDefault) {
      return res.status(403).json({ error: 'Cannot edit default templates' });
    }

    if (name !== undefined) template.name = name;
    if (description !== undefined) template.description = description;
    if (nodes !== undefined) template.nodes = nodes;
    if (edges !== undefined) template.edges = edges;
    if (category !== undefined) template.category = category;
    if (isActive !== undefined) template.isActive = isActive;

    await templateRepo.save(template);

    logger.info('Updated workflow template', { templateId: id });
    return res.json(template);
  } catch (error) {
    logger.error('Failed to update workflow template', { error });
    return res.status(500).json({ error: 'Failed to update template' });
  }
});

/**
 * DELETE /api/workflows/templates/:id
 * Delete a workflow template
 */
router.delete('/templates/:id', async (req: any, res) => {
  try {
    const { id } = req.params;

    const templateRepo = AppDataSource.getRepository(WorkflowTemplate);
    const template = await templateRepo.findOne({ where: { id } });

    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }

    // Don't allow deleting default templates
    if (template.isDefault) {
      return res.status(403).json({ error: 'Cannot delete default templates' });
    }

    await templateRepo.remove(template);

    logger.info('Deleted workflow template', { templateId: id });
    return res.json({ success: true });
  } catch (error) {
    logger.error('Failed to delete workflow template', { error });
    return res.status(500).json({ error: 'Failed to delete template' });
  }
});

// ============================================
// WORKFLOW EXECUTIONS
// ============================================

/**
 * POST /api/workflows/executions
 * Start a new workflow execution from template
 */
router.post('/executions', async (req: any, res) => {
  try {
    const { projectId, templateId } = req.body;
    const userId = req.user.id;

    if (!projectId || !templateId) {
      return res.status(400).json({ error: 'projectId and templateId are required' });
    }

    const execution = await workflowExecutionService.startWorkflow(
      projectId,
      templateId,
      userId
    );

    logger.info('Started workflow execution', {
      executionId: execution.id,
      projectId,
      templateId,
    });

    return res.status(201).json(execution);
  } catch (error: any) {
    logger.error('Failed to start workflow execution', { error: error.message });
    return res.status(500).json({ error: error.message || 'Failed to start workflow' });
  }
});

/**
 * POST /api/workflows/executions/estimate
 * 🎯 Get estimated credit cost for a workflow BEFORE starting
 */
router.post('/executions/estimate', async (req: any, res) => {
  try {
    const { projectId } = req.body;
    const userId = req.user.id;

    if (!projectId) {
      return res.status(400).json({ error: 'projectId is required' });
    }

    // Get project with workspace
    const projectRepo = AppDataSource.getRepository(Project);
    const agentRepo = AppDataSource.getRepository(Agent);

    const project = await projectRepo.findOne({ 
      where: { id: projectId },
      relations: ['workspace']
    });

    if (!project || !project.workspace) {
      return res.status(404).json({ error: 'Project or workspace not found' });
    }

    // Get active agents for this workspace
    const agents = await agentRepo.find({
      where: { 
        workspace: { id: project.workspace.id },
        isActive: true
      }
    });

    if (agents.length === 0) {
      return res.json({
        totalEstimatedCredits: 0,
        agentBreakdown: [],
        currentBalance: 0,
        hasEnoughCredits: false,
        warningMessage: 'No agents found. Create agents first.',
      });
    }

    // Use CreditService to estimate workflow credits
    const estimate = await CreditService.estimateWorkflowCredits(
      agents.map(a => ({ role: a.role, id: a.id })),
      userId
    );

    logger.info('💰 Workflow credit estimate calculated', {
      projectId,
      agentCount: agents.length,
      estimatedCredits: estimate.totalEstimatedCredits,
      hasEnoughCredits: estimate.hasEnoughCredits,
    });

    return res.json(estimate);
  } catch (error: any) {
    logger.error('Failed to estimate workflow credits', { error: error.message });
    return res.status(500).json({ error: error.message || 'Failed to estimate credits' });
  }
});

/**
 * POST /api/workflows/executions/dynamic
 * Start a workflow using project's existing agents (no template needed)
 */
router.post('/executions/dynamic', async (req: any, res) => {
  try {
    const { projectId } = req.body;
    const userId = req.user.id;

    if (!projectId) {
      return res.status(400).json({ error: 'projectId is required' });
    }

    const execution = await workflowExecutionService.startWorkflowFromAgents(projectId, userId);

    logger.info('Started dynamic workflow execution from agents', {
      executionId: execution.id,
      projectId,
      nodeCount: execution.nodes?.length,
    });

    return res.status(201).json(execution);
  } catch (error: any) {
    logger.error('Failed to start dynamic workflow', { error: error.message });
    return res.status(500).json({ error: error.message || 'Failed to start workflow' });
  }
});

/**
 * GET /api/workflows/executions/:id
 * Get execution status
 */
router.get('/executions/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const execution = await workflowExecutionService.getExecution(id);

    if (!execution) {
      return res.status(404).json({ error: 'Execution not found' });
    }

    return res.json(execution);
  } catch (error) {
    logger.error('Failed to fetch execution', { error });
    return res.status(500).json({ error: 'Failed to fetch execution' });
  }
});

/**
 * GET /api/workflows/executions/project/:projectId
 * Get active execution for a project
 */
router.get('/executions/project/:projectId', async (req, res) => {
  try {
    const { projectId } = req.params;
    
    const execution = await workflowExecutionService.getActiveExecution(projectId);

    res.json(execution || null);
  } catch (error) {
    logger.error('Failed to fetch project execution', { error });
    res.status(500).json({ error: 'Failed to fetch execution' });
  }
});

/**
 * GET /api/workflows/executions/project/:projectId/history
 * Get all executions for a project
 */
router.get('/executions/project/:projectId/history', async (req, res) => {
  try {
    const { projectId } = req.params;
    
    const executionRepo = AppDataSource.getRepository(WorkflowExecution);
    const executions = await executionRepo.find({
      where: { projectId },
      relations: ['template'],
      order: { createdAt: 'DESC' },
      take: 20,
    });

    res.json(executions);
  } catch (error) {
    logger.error('Failed to fetch execution history', { error });
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

/**
 * POST /api/workflows/executions/:id/pause
 * Pause a running execution
 */
router.post('/executions/:id/pause', async (req, res) => {
  try {
    const { id } = req.params;
    
    const execution = await workflowExecutionService.pauseExecution(id);
    res.json(execution);
  } catch (error: any) {
    logger.error('Failed to pause execution', { error: error.message });
    res.status(500).json({ error: error.message || 'Failed to pause' });
  }
});

/**
 * POST /api/workflows/executions/:id/resume
 * Resume a paused execution
 */
router.post('/executions/:id/resume', async (req, res) => {
  try {
    const { id } = req.params;
    const { feedback } = req.body;
    
    const execution = await workflowExecutionService.resumeExecution(id, feedback);
    res.json(execution);
  } catch (error: any) {
    logger.error('Failed to resume execution', { error: error.message });
    res.status(500).json({ error: error.message || 'Failed to resume' });
  }
});

/**
 * POST /api/workflows/executions/:id/stop
 * Stop an execution completely
 */
router.post('/executions/:id/stop', async (req, res) => {
  try {
    const { id } = req.params;
    
    const execution = await workflowExecutionService.stopExecution(id);
    res.json(execution);
  } catch (error: any) {
    logger.error('Failed to stop execution', { error: error.message });
    res.status(500).json({ error: error.message || 'Failed to stop' });
  }
});

/**
 * POST /api/workflows/executions/:id/reset
 * Reset all node states to pending and allow restart from beginning
 */
router.post('/executions/:id/reset', async (req, res) => {
  try {
    const { id } = req.params;
    
    const executionRepo = AppDataSource.getRepository(WorkflowExecution);
    const execution = await executionRepo.findOne({
      where: { id },
      relations: ['project', 'project.workspace'],
    });

    if (!execution) {
      return res.status(404).json({ error: 'Execution not found' });
    }

    // Reset all node states to pending
    const resetNodeStates: Record<string, any> = {};
    for (const node of execution.nodes || []) {
      resetNodeStates[node.id] = {
        status: 'pending',
        deliverables: [],
      };
    }

    // Update execution state
    execution.status = 'pending';
    execution.nodeStates = resetNodeStates;
    execution.activeNodeIds = [];

    await executionRepo.save(execution);

    logger.info('🔄 Workflow execution reset', { executionId: id });

    // Emit WebSocket event
    const { emitToWorkspace } = await import('../websocket/WebSocketService');
    emitToWorkspace(execution.project.workspace.id, 'workflow:reset', {
      executionId: id,
      nodeStates: resetNodeStates,
    });

    return res.json({
      success: true,
      execution,
      message: 'Workflow reset to pending state',
    });
  } catch (error: any) {
    logger.error('Failed to reset execution', { error: error.message });
    return res.status(500).json({ error: error.message || 'Failed to reset' });
  }
});

/**
 * PATCH /api/workflows/executions/:id/node-position
 * Save a node's position after drag
 */
router.patch('/executions/:id/node-position', async (req, res) => {
  try {
    const { id } = req.params;
    const { nodeId, position } = req.body;

    if (!nodeId || !position) {
      return res.status(400).json({ error: 'nodeId and position are required' });
    }

    const executionRepo = AppDataSource.getRepository(WorkflowExecution);
    const execution = await executionRepo.findOne({ where: { id } });

    if (!execution) {
      return res.status(404).json({ error: 'Execution not found' });
    }

    // Update the node's position in the nodes array
    // Create a DEEP copy to ensure TypeORM detects the change in JSON structure
    const nodes = JSON.parse(JSON.stringify(execution.nodes));
    const nodeIndex = nodes.findIndex((n: any) => n.id === nodeId);
    
    if (nodeIndex !== -1) {
      nodes[nodeIndex].position = position;
      
      // Use update() to specifically target the nodes column, avoiding potential hooks/listeners on save()
      await executionRepo.update(id, { nodes });
      
      logger.info('💾 Node position saved', { executionId: id, nodeId, position });
      return res.json({ success: true, nodeId, position });
    }
    
    return res.status(404).json({ error: 'Node not found in execution' });
  } catch (error: any) {
    logger.error('Failed to save node position', { error: error.message });
    return res.status(500).json({ error: error.message || 'Failed to save position' });
  }
});

/**
 * POST /api/workflows/executions/:id/add-node
 * Add a new node (agent + task) to workflow execution
 */
router.post('/executions/:id/add-node', async (req: any, res) => {
  try {
    const { id } = req.params;
    // Accept both 'connectFrom' and 'connectToNodeId' for compatibility
    const { agentRole, position, connectFrom, connectToNodeId, taskTemplate, customTask } = req.body;
    const sourceNodeId = connectFrom || connectToNodeId; // Use whichever is provided

    if (!agentRole || !position) {
      return res.status(400).json({ error: 'agentRole and position are required' });
    }

    const result = await workflowExecutionService.addNodeToExecution(id, {
      agentRole,
      position,
      connectFrom: sourceNodeId,
      taskTemplate,
      customTask, // User-provided task description
    });

    return res.json({
      success: true,
      node: result.node,
      edge: result.edge,
      agent: {
        id: result.agent.id,
        name: result.agent.name,
        role: result.agent.role,
        color: result.agent.color,
      },
      task: {
        id: result.task.id,
        title: result.task.title,
      },
    });
  } catch (error: any) {
    logger.error('Failed to add node to execution', { error: error.message });
    return res.status(500).json({ error: error.message || 'Failed to add node' });
  }
});

/**
 * POST /api/workflows/executions/:id/add-edge
 * Connect two nodes with an edge
 */
router.post('/executions/:id/add-edge', async (req: any, res) => {
  try {
    const { id } = req.params;
    const { source, target } = req.body;

    if (!source || !target) {
      return res.status(400).json({ error: 'source and target are required' });
    }

    const edge = await workflowExecutionService.addEdgeToExecution(id, source, target);

    return res.json({
      success: true,
      edge,
    });
  } catch (error: any) {
    logger.error('Failed to add edge to execution', { error: error.message });
    return res.status(500).json({ error: error.message || 'Failed to add edge' });
  }
});

/**
 * DELETE /api/workflows/executions/:id/node/:nodeId
 * Remove a node from workflow execution
 */
router.delete('/executions/:id/node/:nodeId', async (req: any, res) => {
  try {
    const { id, nodeId } = req.params;

    await workflowExecutionService.removeNodeFromExecution(id, nodeId);

    return res.json({
      success: true,
      message: 'Node removed successfully',
    });
  } catch (error: any) {
    logger.error('Failed to remove node from execution', { error: error.message });
    return res.status(500).json({ error: error.message || 'Failed to remove node' });
  }
});

/**
 * POST /api/workflows/executions/:id/human-review
 * Add human review to node context
 */
router.post('/executions/:id/human-review', async (req, res) => {
  try {
    const { id } = req.params;
    const { nodeId, review, agentRole } = req.body;

    if (!nodeId || !review) {
      return res.status(400).json({ error: 'nodeId and review are required' });
    }

    const executionRepo = AppDataSource.getRepository(WorkflowExecution);
    const execution = await executionRepo.findOne({ where: { id } });

    if (!execution) {
      return res.status(404).json({ error: 'Execution not found' });
    }

    // Initialize context if it doesn't exist or is empty
    // Create deep copy to ensure TypeORM detects changes
    const context = JSON.parse(JSON.stringify(execution.context || {}));
    if (!context || Object.keys(context).length === 0) {
      context.deliverables = [];
      context.projectKnowledge = {
        userInsights: [],
        designDecisions: [],
        constraints: [],
        goals: []
      };
      context.humanFeedback = [];
      context.humanReviews = [];
      context.variables = {};
    }

    // Ensure humanReviews array exists
    if (!context.humanReviews) {
      context.humanReviews = [];
    }

    context.humanReviews.push({
      nodeId,
      agentRole,
      review,
      timestamp: new Date().toISOString(),
    });

    // Also update the node state to include the review
    // Create deep copy to ensure TypeORM detects changes
    const nodeStates = JSON.parse(JSON.stringify(execution.nodeStates || {}));
    if (nodeStates[nodeId]) {
      nodeStates[nodeId].humanReview = review;
    } else {
      // Create node state if it doesn't exist
      nodeStates[nodeId] = { humanReview: review };
    }

    // Use update() with explicit column assignment to ensure TypeORM persists JSON changes
    await executionRepo.update(id, { 
      context, 
      nodeStates 
    });

    logger.info('📝 Human review added', { executionId: id, nodeId, agentRole });

    return res.json({ success: true, review });
  } catch (error: any) {
    logger.error('Failed to add human review', { error: error.message });
    return res.status(500).json({ error: error.message || 'Failed to add review' });
  }
});

export default router;
