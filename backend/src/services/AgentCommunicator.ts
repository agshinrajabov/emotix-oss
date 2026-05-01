import { EventEmitter } from 'eventemitter3';
import { AppDataSource } from '../config/database';
import { AgentMessage } from '../models/AgentMessage';
import { Agent } from '../models/Agent';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { logger } from '../config/logger';

/**
 * AgentCommunicator - Manages communication between AI agents
 * Simplified for OpenAI SDK - handles message storage and broadcasting
 * Agent message processing is now handled by SDK agents through tools
 */
export class AgentCommunicator extends EventEmitter {
  /**
   * Send message from one agent to another
   */
  async sendMessage(
    senderId: string,
    receiverId: string,
    content: string,
    type: string = 'message',
    metadata?: any
  ): Promise<AgentMessage> {
    const messageRepository = AppDataSource.getRepository(AgentMessage);
    const agentRepository = AppDataSource.getRepository(Agent);

    // Get sender and receiver with relations
    const sender = await agentRepository.findOne({ 
      where: { id: senderId },
      relations: ['workspace'],
    });
    const receiver = await agentRepository.findOne({ 
      where: { id: receiverId },
      relations: ['workspace'],
    });

    if (!sender) {
      logger.error('❌ Sender not found', { senderId, receiverId });
      throw new Error(`Sender agent ${senderId} not found`);
    }
    
    if (!receiver) {
      logger.error('❌ Receiver not found', { senderId, receiverId });
      throw new Error(`Receiver agent ${receiverId} not found`);
    }
    
    // ✅ Validate workspace relation
    if (!sender.workspace) {
      logger.error('❌ Sender workspace not loaded', { senderId });
      throw new Error(`Sender agent ${senderId} workspace not loaded`);
    }

    logger.info('Agent message', {
      senderId,
      receiverId,
      type,
      contentLength: content.length,
    });

    // Save message to database
    const message = messageRepository.create({
      sender,
      receiver,
      content,
      type,
      metadata,
      isRead: false,
    });

    const savedMessage = await messageRepository.save(message);

    // Broadcast to WebSocket clients
    emitToWorkspace(sender.workspace.id, 'agent_message', {
      message: {
        id: savedMessage.id,
        content: savedMessage.content,
        type: savedMessage.type,
        timestamp: savedMessage.timestamp,
      },
      sender: {
        id: sender.id,
        name: sender.name,
        role: sender.role,
        avatarConfig: sender.avatarConfig,
      },
      receiver: {
        id: receiver.id,
        name: receiver.name,
        role: receiver.role,
        avatarConfig: receiver.avatarConfig,
      },
    });

    return savedMessage;
  }

  /**
   * Get conversation history between two agents
   */
  async getConversationHistory(
    agentId1: string,
    agentId2: string,
    limit: number = 20
  ): Promise<AgentMessage[]> {
    const messageRepository = AppDataSource.getRepository(AgentMessage);

    return await messageRepository
      .createQueryBuilder('message')
      .leftJoinAndSelect('message.sender', 'sender')
      .leftJoinAndSelect('message.receiver', 'receiver')
      .where(
        '(message.senderId = :agent1 AND message.receiverId = :agent2) OR (message.senderId = :agent2 AND message.receiverId = :agent1)',
        { agent1: agentId1, agent2: agentId2 }
      )
      .orderBy('message.timestamp', 'DESC')
      .limit(limit)
      .getMany();
  }

  /**
   * Mark messages as read
   */
  async markAsRead(messageIds: string[]): Promise<void> {
    const messageRepository = AppDataSource.getRepository(AgentMessage);

    await messageRepository
      .createQueryBuilder()
      .update()
      .set({ isRead: true })
      .whereInIds(messageIds)
      .execute();
  }

  /**
   * Get unread message count for an agent
   */
  async getUnreadCount(agentId: string): Promise<number> {
    const messageRepository = AppDataSource.getRepository(AgentMessage);

    return await messageRepository
      .createQueryBuilder('message')
      .where('message.receiverId = :agentId', { agentId })
      .andWhere('message.isRead = false')
      .getCount();
  }
}

// Export singleton instance
export const agentCommunicator = new AgentCommunicator();
