import { Router, Response } from 'express';
import { AppDataSource } from '../config/database';
import { AgentConnection } from '../models/AgentConnection';
import { Agent } from '../models/Agent';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { logger } from '../config/logger';
import { validateUUID } from '../middleware/validateUUID';
import { emitToWorkspace } from '../websocket/WebSocketService';
// import { agentOrchestrator } from '../services/AgentOrchestrator'; // 🔥 REMOVED: Agent handoffs disabled

const router = Router();

// All routes require authentication
router.use(authMiddleware);

/**
 * GET /api/connections/workspace/:workspaceId
 * Get all agent connections for a workspace
 */
router.get('/workspace/:workspaceId', validateUUID('workspaceId'), async (req: AuthRequest, res: Response) => {
  try {
    const connectionRepository = AppDataSource.getRepository(AgentConnection);

    const connections = await connectionRepository.find({
      where: {
        workspace: { id: req.params.workspaceId },
        isActive: true,
      },
      relations: ['fromAgent', 'toAgent'],
      order: {
        createdAt: 'DESC',
      },
    });

    res.json({ data: connections });
  } catch (error) {
    logger.error('Get connections error', {
      userId: req.userId,
      workspaceId: req.params.workspaceId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to fetch connections' });
  }
});

/**
 * POST /api/connections
 * Create a new agent connection
 */
router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const { workspaceId, fromAgentId, toAgentId, connectionType, description, reason, approvalMode } = req.body;

    const agentRepository = AppDataSource.getRepository(Agent);
    const connectionRepository = AppDataSource.getRepository(AgentConnection);

    // Verify agents exist
    const [fromAgent, toAgent] = await Promise.all([
      agentRepository.findOne({ 
        where: { id: fromAgentId },
        relations: ['workspace', 'workspace.owner'],
      }),
      agentRepository.findOne({ 
        where: { id: toAgentId },
        relations: ['workspace'],
      }),
    ]);

    if (!fromAgent || !toAgent) {
      res.status(404).json({ error: 'One or both agents not found' });
      return;
    }

    // Verify ownership
    if (fromAgent.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Check if connection already exists
    const existing = await connectionRepository.findOne({
      where: {
        workspace: { id: workspaceId },
        fromAgent: { id: fromAgentId },
        toAgent: { id: toAgentId },
        connectionType,
        isActive: true,
      },
    });

    if (existing) {
      res.status(400).json({ error: 'Connection already exists' });
      return;
    }

    // Create connection
    const connection = connectionRepository.create({
      workspace: { id: workspaceId },
      fromAgent: { id: fromAgentId },
      toAgent: { id: toAgentId },
      connectionType,
      description: description || null,
      reason: reason || null,
      approvalMode: (connectionType === 'approval' && approvalMode) ? approvalMode : null,
    });

    await connectionRepository.save(connection);

    // Reload with relations
    const savedConnection = await connectionRepository.findOne({
      where: { id: connection.id },
      relations: ['fromAgent', 'toAgent'],
    });

    logger.info('Agent connection created', {
      userId: req.userId,
      connectionId: connection.id,
      from: fromAgent.name,
      to: toAgent.name,
      type: connectionType,
    });

    // 🔥 REMOVED: refreshAgentHandoffs - Agent handoffs disabled

    // Emit WebSocket event
    emitToWorkspace(workspaceId, 'connection_created', {
      connection: savedConnection,
    });

    res.status(201).json({
      data: savedConnection,
      message: 'Connection created successfully',
    });
  } catch (error) {
    logger.error('Create connection error', {
      userId: req.userId,
      body: req.body,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to create connection' });
  }
});

/**
 * PATCH /api/connections/:connectionId
 * Update an agent connection (e.g., reason, type, status)
 */
router.patch('/:connectionId', validateUUID('connectionId'), async (req: AuthRequest, res: Response) => {
  try {
    const { connectionType, reason, isActive, approvalMode } = req.body;
    const connectionRepository = AppDataSource.getRepository(AgentConnection);

    const connection = await connectionRepository.findOne({
      where: { id: req.params.connectionId },
      relations: ['workspace', 'workspace.owner', 'fromAgent', 'toAgent'],
    });

    if (!connection) {
      res.status(404).json({ error: 'Connection not found' });
      return;
    }

    // Verify ownership
    if (connection.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Update fields
    if (connectionType !== undefined) connection.connectionType = connectionType;
    if (reason !== undefined) connection.reason = reason;
    if (isActive !== undefined) connection.isActive = isActive;
    if (approvalMode !== undefined) connection.approvalMode = approvalMode;

    await connectionRepository.save(connection);

    // 🔥 REMOVED: refreshAgentHandoffs - Agent handoffs disabled

    logger.info('Agent connection updated', {
      userId: req.userId,
      connectionId: connection.id,
      updates: { connectionType, reason, isActive },
    });

    // Reload with relations
    const updatedConnection = await connectionRepository.findOne({
      where: { id: connection.id },
      relations: ['fromAgent', 'toAgent'],
    });

    // Emit WebSocket event
    emitToWorkspace(connection.workspace.id, 'connection_updated', {
      connection: updatedConnection,
    });

    res.json({
      data: updatedConnection,
      message: 'Connection updated successfully',
    });
  } catch (error) {
    logger.error('Update connection error', {
      userId: req.userId,
      connectionId: req.params.connectionId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to update connection' });
  }
});

/**
 * DELETE /api/connections/:connectionId
 * Delete/deactivate an agent connection
 */
router.delete('/:connectionId', validateUUID('connectionId'), async (req: AuthRequest, res: Response) => {
  try {
    const connectionRepository = AppDataSource.getRepository(AgentConnection);

    const connection = await connectionRepository.findOne({
      where: { id: req.params.connectionId },
      relations: ['workspace', 'workspace.owner', 'fromAgent', 'toAgent'],
    });

    if (!connection) {
      res.status(404).json({ error: 'Connection not found' });
      return;
    }

    // Verify ownership
    if (connection.workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    connection.isActive = false;
    await connectionRepository.save(connection);

    // 🔥 REMOVED: refreshAgentHandoffs - Agent handoffs disabled

    logger.info('Agent connection deleted', {
      userId: req.userId,
      connectionId: connection.id,
    });

    // Emit WebSocket event
    emitToWorkspace(connection.workspace.id, 'connection_deleted', {
      connectionId: connection.id,
    });

    res.json({ message: 'Connection deleted successfully' });
  } catch (error) {
    logger.error('Delete connection error', {
      userId: req.userId,
      connectionId: req.params.connectionId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to delete connection' });
  }
});

export default router;

