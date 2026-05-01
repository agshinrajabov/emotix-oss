import { Router, Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/auth';
import { AppDataSource } from '../config/database';
import { AgentTool } from '../models/AgentTool';
import { Agent } from '../models/Agent';
import { logger } from '../config/logger';
import { ResearchToolRegistry } from '../services/ResearchToolRegistry';

const router = Router();

// Apply authentication to all routes
router.use(authenticate);

/**
 * GET /api/agent-tools/:agentId
 * Get all tools for a specific agent (both default and custom)
 */
router.get('/:agentId', async (req: AuthRequest, res: Response) => {
  try {
    const { agentId } = req.params;

    const agentRepo = AppDataSource.getRepository(Agent);
    const agent = await agentRepo.findOne({
      where: { id: agentId },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    // Verify ownership
    if (agent.workspace.owner.id !== req.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    // Get default tools for this agent's role
    const defaultTools = await ResearchToolRegistry.getToolsForAgent(agent);

    // Get user-customized tools
    const toolRepo = AppDataSource.getRepository(AgentTool);
    const customTools = await toolRepo.find({
      where: { agent: { id: agentId } },
    });

    // Merge: default tools + user customizations
    const toolsWithStatus = defaultTools.map((tool: any) => {
      const customTool = customTools.find((ct) => ct.toolName === tool.name);
      
      return {
        name: tool.name,
        description: tool.description,
        category: tool.category,
        roles: tool.roles,
        isDefault: true,
        isEnabled: customTool ? customTool.isEnabled : true, // Default: enabled
        customConfig: customTool?.customConfig,
        notes: customTool?.notes,
        customToolId: customTool?.id,
      };
    });

    // Add any custom tools that aren't in defaults (user-added)
    const customOnlyTools = customTools.filter(
      (ct) => !defaultTools.some((dt: any) => dt.name === ct.toolName)
    );

    const allTools = [
      ...toolsWithStatus,
      ...customOnlyTools.map((ct) => ({
        name: ct.toolName,
        description: 'Custom tool',
        category: 'custom' as const,
        roles: [],
        isDefault: false,
        isEnabled: ct.isEnabled,
        customConfig: ct.customConfig,
        notes: ct.notes,
        customToolId: ct.id,
      })),
    ];

    return res.json({
      data: {
        agent: {
          id: agent.id,
          name: agent.name,
          role: agent.role,
        },
        tools: allTools,
        totalTools: allTools.length,
        enabledTools: allTools.filter((t) => t.isEnabled).length,
      },
      message: 'Agent tools retrieved successfully',
    });
  } catch (error) {
    logger.error('Failed to fetch agent tools', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return res.status(500).json({ error: 'Failed to fetch agent tools' });
  }
});

/**
 * POST /api/agent-tools/:agentId/toggle
 * Enable/disable a specific tool for an agent
 */
router.post('/:agentId/toggle', async (req: AuthRequest, res: Response) => {
  try {
    const { agentId } = req.params;
    const { toolName, isEnabled } = req.body;

    if (!toolName || typeof isEnabled !== 'boolean') {
      return res.status(400).json({ error: 'toolName and isEnabled are required' });
    }

    const agentRepo = AppDataSource.getRepository(Agent);
    const agent = await agentRepo.findOne({
      where: { id: agentId },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    // Verify ownership
    if (agent.workspace.owner.id !== req.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const toolRepo = AppDataSource.getRepository(AgentTool);

    // Check if tool config already exists
    let toolConfig = await toolRepo.findOne({
      where: {
        agent: { id: agentId },
        toolName,
      },
    });

    if (toolConfig) {
      // Update existing
      toolConfig.isEnabled = isEnabled;
      await toolRepo.save(toolConfig);
    } else {
      // Create new
      toolConfig = toolRepo.create({
        agent,
        workspace: agent.workspace,
        toolName,
        isEnabled,
      });
      await toolRepo.save(toolConfig);
    }

    logger.info('Tool toggled', {
      agentId,
      toolName,
      isEnabled,
    });

    return res.json({
      data: toolConfig,
      message: `Tool ${isEnabled ? 'enabled' : 'disabled'} successfully`,
    });
  } catch (error) {
    logger.error('Failed to toggle tool', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return res.status(500).json({ error: 'Failed to toggle tool' });
  }
});

/**
 * PUT /api/agent-tools/:agentId/configure
 * Update tool configuration/notes
 */
router.put('/:agentId/configure', async (req: AuthRequest, res: Response) => {
  try {
    const { agentId } = req.params;
    const { toolName, customConfig, notes } = req.body;

    if (!toolName) {
      return res.status(400).json({ error: 'toolName is required' });
    }

    const agentRepo = AppDataSource.getRepository(Agent);
    const agent = await agentRepo.findOne({
      where: { id: agentId },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    // Verify ownership
    if (agent.workspace.owner.id !== req.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const toolRepo = AppDataSource.getRepository(AgentTool);

    let toolConfig = await toolRepo.findOne({
      where: {
        agent: { id: agentId },
        toolName,
      },
    });

    if (toolConfig) {
      // Update existing
      if (customConfig !== undefined) toolConfig.customConfig = customConfig;
      if (notes !== undefined) toolConfig.notes = notes;
      await toolRepo.save(toolConfig);
    } else {
      // Create new
      toolConfig = toolRepo.create({
        agent,
        workspace: agent.workspace,
        toolName,
        customConfig,
        notes,
        isEnabled: true,
      });
      await toolRepo.save(toolConfig);
    }

    return res.json({
      data: toolConfig,
      message: 'Tool configuration updated successfully',
    });
  } catch (error) {
    logger.error('Failed to configure tool', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return res.status(500).json({ error: 'Failed to configure tool' });
  }
});

/**
 * GET /api/agent-tools/available
 * Get all available tools in the system
 */
router.get('/available/all', async (_req: AuthRequest, res: Response) => {
  try {
    const allTools = ResearchToolRegistry.getAllTools();

    const toolsByCategory = allTools.reduce((acc, tool) => {
      if (!acc[tool.category]) {
        acc[tool.category] = [];
      }
      acc[tool.category].push({
        name: tool.name,
        description: tool.description,
        roles: tool.roles,
        category: tool.category,
      });
      return acc;
    }, {} as Record<string, any[]>);

    return res.json({
      data: {
        tools: allTools.map((t) => ({
          name: t.name,
          description: t.description,
          category: t.category,
          roles: t.roles,
        })),
        byCategory: toolsByCategory,
        totalTools: allTools.length,
      },
      message: 'Available tools retrieved successfully',
    });
  } catch (error) {
    logger.error('Failed to fetch available tools', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return res.status(500).json({ error: 'Failed to fetch available tools' });
  }
});

export default router;

