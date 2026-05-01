import { Router, Response } from 'express';
import { AppDataSource } from '../config/database';
import { Agent } from '../models/Agent';
import { AgentMessage } from '../models/AgentMessage';
import { Workspace } from '../models/Workspace';
import { AuthRequest, authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/validation';
// import { agentOrchestrator } from '../services/AgentOrchestrator'; // 🔥 REMOVED: No agent instances
import { agentCommunicator } from '../services/AgentCommunicator';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { updateAgentPositionSchema, sendMessageSchema, updateAgentSchema } from '../schemas';
import { validateUUID } from '../middleware/validateUUID';
import { logger } from '../config/logger';

const router = Router();

// All agent routes require authentication
router.use(authenticate);

/**
 * GET /api/agents/:id
 * Get agent by ID
 */
router.get('/:id', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const agentRepository = AppDataSource.getRepository(Agent);

    const agent = await agentRepository.findOne({
      where: { id: req.params.id },
      relations: ['workspace', 'workspace.owner', 'reportsTo'],
    });

    if (!agent) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }

    // Verify ownership
    if (agent.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    res.json({ data: agent });
  } catch (error) {
    logger.error('Get agent error', {
      userId: req.userId,
      agentId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch agent' });
  }
});

/**
 * PATCH /api/agents/:id
 * Update agent details
 */
router.patch('/:id', validateUUID('id'), validateBody(updateAgentSchema), async (req: AuthRequest, res: Response) => {
  try {
    const agentRepository = AppDataSource.getRepository(Agent);

    const agent = await agentRepository.findOne({
      where: { id: req.params.id },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!agent) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }

    // Verify ownership
    if (agent.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Update allowed fields
    const { name, role, seniorityLevel, personalityTraits, llmModel, temperature, isActive } = req.body;
    
    if (name !== undefined) agent.name = name;
    if (role !== undefined) agent.role = role;
    if (seniorityLevel !== undefined) agent.seniorityLevel = seniorityLevel;
    if (personalityTraits !== undefined) agent.personalityTraits = personalityTraits;
    if (llmModel !== undefined) agent.llmModel = llmModel;
    if (temperature !== undefined) agent.temperature = temperature;
    if (isActive !== undefined) agent.isActive = isActive;

    // Update system prompt if role/seniority changes
    if (name !== undefined || role !== undefined || seniorityLevel !== undefined) {
      agent.systemPrompt = `You are ${agent.name}, a ${agent.seniorityLevel} ${agent.role}.`;
    }

    await agentRepository.save(agent);

    // Broadcast agent update
    emitToWorkspace(agent.workspace.id, 'agent_updated', {
      agentId: agent.id,
      updates: req.body,
    });

    res.json({
      data: agent,
      message: 'Agent updated successfully',
    });
  } catch (error) {
    logger.error('Update agent error', {
      userId: req.userId,
      agentId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to update agent' });
  }
});

/**
 * PATCH /api/agents/:id/position
 * Update agent position
 */
router.patch('/:id/position', validateUUID('id'), validateBody(updateAgentPositionSchema), async (req: AuthRequest, res: Response) => {
  try {
    const agentRepository = AppDataSource.getRepository(Agent);

    const agent = await agentRepository.findOne({
      where: { id: req.params.id },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!agent) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }

    // Verify ownership
    if (agent.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Update position
    agent.position = req.body;
    await agentRepository.save(agent);

    // Broadcast position update
    emitToWorkspace(agent.workspace.id, 'agent_positioned', {
      agentId: agent.id,
      position: agent.position,
    });

    res.json({
      data: agent,
      message: 'Position updated successfully',
    });
  } catch (error) {
    logger.error('Update position error', {
      userId: req.userId,
      agentId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to update position' });
  }
});

/**
 * POST /api/agents/:id/messages
 * Send message from agent to another agent
 */
router.post('/:id/messages', validateUUID('id'), validateBody(sendMessageSchema), async (req: AuthRequest, res: Response) => {
  try {
    const agentRepository = AppDataSource.getRepository(Agent);

    const agent = await agentRepository.findOne({
      where: { id: req.params.id },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!agent) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }

    // Verify ownership
    if (agent.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Send message through communicator
    const message = await agentCommunicator.sendMessage(
      req.params.id,
      req.body.receiverId,
      req.body.content,
      req.body.type
    );

    res.status(201).json({
      data: message,
      message: 'Message sent successfully',
    });
  } catch (error) {
    logger.error('Send message error', {
      userId: req.userId,
      agentId: req.params.id,
      receiverId: req.body.receiverId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to send message' });
  }
});

/**
 * GET /api/agents/:id/messages
 * Get messages for an agent
 */
router.get('/:id/messages', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const agentRepository = AppDataSource.getRepository(Agent);
    const messageRepository = AppDataSource.getRepository(AgentMessage);

    const agent = await agentRepository.findOne({
      where: { id: req.params.id },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!agent) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }

    // Verify ownership
    if (agent.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Get messages
    const messages = await messageRepository
      .createQueryBuilder('message')
      .leftJoinAndSelect('message.sender', 'sender')
      .leftJoinAndSelect('message.receiver', 'receiver')
      .where('message.senderId = :agentId OR message.receiverId = :agentId', {
        agentId: req.params.id,
      })
      .orderBy('message.timestamp', 'DESC')
      .limit(50)
      .getMany();

    res.json({ data: messages });
  } catch (error) {
    logger.error('Get messages error', {
      userId: req.userId,
      agentId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

/**
 * PATCH /api/agents/:id/analytics-config
 * Update agent's Google Analytics configuration
 * Only for eligible roles: data_analyst, marketing_specialist, product_manager, business_analyst
 */
router.patch('/:id/analytics-config', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const agentRepository = AppDataSource.getRepository(Agent);
    const { analyticsPropertyId } = req.body;

    const agent = await agentRepository.findOne({
      where: { id: req.params.id },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!agent) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }

    // Verify ownership
    if (agent.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Check if role is eligible for analytics
    const eligibleRoles = ['data_analyst', 'marketing_specialist', 'product_manager', 'business_analyst'];
    const normalizedRole = agent.role.toLowerCase().replace(/\s+/g, '_');
    if (!eligibleRoles.includes(normalizedRole)) {
      res.status(400).json({ error: 'This agent role is not eligible for analytics configuration' });
      return;
    }

    // Store analytics config in skills array (or could use a dedicated field)
    // For now, store as a special metadata entry
    const analyticsConfig = { analyticsPropertyId };
    
    // Store in agent's skills as a JSON-encoded config (simple approach)
    // Better: Add a dedicated 'config' JSONB column to Agent model
    const analyticsSkillIndex = agent.skills.findIndex(s => s.startsWith('__analytics_config:'));
    const configEntry = `__analytics_config:${JSON.stringify(analyticsConfig)}`;
    
    if (analyticsSkillIndex >= 0) {
      agent.skills[analyticsSkillIndex] = configEntry;
    } else {
      agent.skills.push(configEntry);
    }

    await agentRepository.save(agent);

    logger.info('📊 Agent analytics config updated', {
      agentId: agent.id,
      agentRole: agent.role,
      analyticsPropertyId,
    });

    res.json({
      data: { analyticsPropertyId },
      message: 'Analytics configuration updated successfully',
    });
  } catch (error) {
    logger.error('Update analytics config error', {
      userId: req.userId,
      agentId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to update analytics configuration' });
  }
});

/**
 * PATCH /api/agents/:id/figma-config
 * Update agent's Figma file configuration
 * Only for eligible roles: ux_designer, product_designer, ui_designer, head_of_ux
 */
router.patch('/:id/figma-config', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const agentRepository = AppDataSource.getRepository(Agent);
    const { figmaFileUrl } = req.body;

    const agent = await agentRepository.findOne({
      where: { id: req.params.id },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!agent) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }

    // Verify ownership
    if (agent.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Check if role is eligible for Figma
    const eligibleRoles = ['ux_designer', 'ux_ui_designer', 'product_designer', 'ui_designer', 'head_of_ux'];
    const normalizedRole = agent.role.toLowerCase().replace(/\s+/g, '_');
    if (!eligibleRoles.includes(normalizedRole)) {
      res.status(400).json({ error: 'This agent role is not eligible for Figma configuration' });
      return;
    }

    // Store figma config in skills array
    const figmaConfig = { figmaFileUrl };
    const figmaSkillIndex = agent.skills.findIndex(s => s.startsWith('__figma_config:'));
    const configEntry = `__figma_config:${JSON.stringify(figmaConfig)}`;
    
    if (figmaSkillIndex >= 0) {
      agent.skills[figmaSkillIndex] = configEntry;
    } else {
      agent.skills.push(configEntry);
    }

    await agentRepository.save(agent);

    logger.info('🎨 Agent Figma config updated', {
      agentId: agent.id,
      agentRole: agent.role,
      figmaFileUrl,
    });

    res.json({
      data: { figmaFileUrl },
      message: 'Figma configuration updated successfully',
    });
  } catch (error) {
    logger.error('Update Figma config error', {
      userId: req.userId,
      agentId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to update Figma configuration' });
  }
});

/**
 * DELETE /api/agents/:id
 * Delete an agent
 */
router.delete('/:id', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const agentRepository = AppDataSource.getRepository(Agent);

    const agent = await agentRepository.findOne({
      where: { id: req.params.id },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!agent) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }

    // Verify ownership
    if (agent.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // 🔥 REMOVED: No agent instances to track - using DirectOpenAI
    // agentOrchestrator.removeAgentInstance(agent.id);

    // Soft delete
    agent.isActive = false;
    await agentRepository.save(agent);

    // ✅ Check if this agent is PO agent in autonomous mode
    const workspaceRepository = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepository.findOne({
      where: { id: agent.workspace.id },
    });

    if (
      workspace &&
      workspace.autonomousConfig &&
      workspace.autonomousConfig.poAgentId === agent.id
    ) {
      // ✅ Switch to background mode instead of deactivating
      logger.info('🔄 PO Agent deleted - Switching to background mode', {
        workspaceId: workspace.id,
        agentId: agent.id,
      });

      // Clear the PO agent ID and switch to background mode
      workspace.autonomousConfig.poAgentId = null;
      workspace.autonomousConfig.backgroundMode = true;
      await workspaceRepository.save(workspace);

      // Emit WebSocket event
      emitToWorkspace(workspace.id, 'autonomous_mode_background', {
        reason: 'PO agent deleted - running in background mode',
        agentId: agent.id,
      });
    }

    res.json({ message: 'Agent deleted successfully' });
  } catch (error) {
    logger.error('Delete agent error', {
      userId: req.userId,
      agentId: req.params.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to delete agent' });
  }
});

export default router;

