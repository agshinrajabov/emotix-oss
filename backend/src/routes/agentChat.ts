import { Router } from 'express';
import { AppDataSource } from '../config/database';
import { UserAgentChat } from '../models/UserAgentChat';
import { Agent } from '../models/Agent';
import { AgentMemory } from '../models/AgentMemory';
import { Task } from '../models/Task';
import { authenticate, AuthRequest } from '../middleware/auth';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { logger } from '../config/logger';
import { CostTrackingService } from '../services/CostTrackingService';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { MemoryService } from '../services/MemoryService';

const router = Router();

const userAgentChatRepo = () => AppDataSource.getRepository(UserAgentChat);
const agentRepo = () => AppDataSource.getRepository(Agent);
const memoryRepo = () => AppDataSource.getRepository(AgentMemory);
const taskRepo = () => AppDataSource.getRepository(Task);

/**
 * Get chat history between user and agent
 */
router.get('/:agentId/history', authenticate, async (req: AuthRequest, res) => {
  try {
    const { agentId } = req.params;
    const { limit = 50 } = req.query;

    const agent = await agentRepo().findOne({
      where: { id: agentId },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    // Verify user has access to this workspace
    if (agent.workspace.owner.id !== req.userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const chatHistory = await userAgentChatRepo().find({
      where: { agent: { id: agentId }, user: { id: req.userId } },
      order: { timestamp: 'DESC' },
      take: Number(limit),
      relations: ['user', 'agent'],
    });

    return res.json({
      data: chatHistory.reverse(),
      message: 'Chat history retrieved successfully',
    });
  } catch (error: any) {
    logger.error('Error fetching chat history', { 
      error: error instanceof Error ? error.message : String(error),
      workspaceId: req.params.workspaceId,
      agentId: req.params.agentId,
    });
    return res.status(500).json({ 
      error: 'Failed to fetch chat history',
      details: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

/**
 * Get agent context (memory + recent tasks)
 */
router.get('/:agentId/context', authenticate, async (req: AuthRequest, res) => {
  try {
    const { agentId } = req.params;

    const agent = await agentRepo().findOne({
      where: { id: agentId },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    // Verify user has access to this workspace
    if (agent.workspace.owner.id !== req.userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get agent's memories (last 10)
    const memories = await memoryRepo().find({
      where: { agent: { id: agentId } },
      order: { createdAt: 'DESC' },
      take: 10,
    });

    // Get agent's recent completed tasks (last 5)
    const recentTasks = await taskRepo().find({
      where: { assignedTo: { id: agentId }, status: 'completed' },
      order: { updatedAt: 'DESC' },
      take: 5,
      relations: ['project'],
    });

    return res.json({
      data: {
        agent: {
          id: agent.id,
          name: agent.name,
          role: agent.role,
          seniority: agent.seniorityLevel,
          personalityTraits: agent.personalityTraits,
        },
        memories: memories.map((m) => ({
          id: m.id,
          content: m.content,
          importance: m.importance,
          type: m.memoryType,
          createdAt: m.createdAt,
        })),
        recentTasks: recentTasks.map((t) => ({
          id: t.id,
          title: t.title,
          description: t.description,
          result: t.result,
          projectName: t.project?.name,
          completedAt: t.updatedAt,
        })),
      },
      message: 'Agent context retrieved successfully',
    });
  } catch (error: any) {
    logger.error('Error fetching agent context', {
      error: error.message,
      agentId: req.params.agentId,
      userId: req.userId,
    });
    return res.status(500).json({ 
      error: 'Failed to fetch agent context',
      details: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

/**
 * Send a message to agent (context-aware chat)
 */
router.post('/:agentId/message', authenticate, async (req: AuthRequest, res) => {
  try {
    const { agentId } = req.params;
    const { message } = req.body;

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required' });
    }

    const agent = await agentRepo().findOne({
      where: { id: agentId },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    // Verify user has access to this workspace
    if (agent.workspace.owner.id !== req.userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // 💰 CREDIT CHECK - Ensure user has enough credits for chat
    const { CreditService } = await import('../services/CreditService');
    const config = await CreditService.getConfig();
    const chatCost = config.taskCreditCosts?.chatMessage || 0.2;
    
    const balance = await CreditService.getBalance(req.userId!);
    if (balance.total < chatCost) {
      logger.warn('💰 Chat blocked: Insufficient credits', {
        userId: req.userId,
        agentId,
        workspaceId: agent.workspace.id,
        requiredCredits: chatCost,
        currentBalance: balance.total,
      });
      return res.status(402).json({ 
        error: 'Insufficient credits',
        required: chatCost,
        balance: balance.total,
        message: 'Please purchase more credits to continue chatting with agents.'
      });
    }

    // Save user's message
    const userMessage = userAgentChatRepo().create({
      user: { id: req.userId },
      agent: { id: agentId },
      senderType: 'user',
      content: message,
    });
    await userAgentChatRepo().save(userMessage);

    // Get agent context for LLM
    const memories = await memoryRepo().find({
      where: { agent: { id: agentId } },
      order: { importance: 'DESC', createdAt: 'DESC' },
      take: 10,
    });

    const recentTasks = await taskRepo().find({
      where: { assignedTo: { id: agentId }, status: 'completed' },
      order: { updatedAt: 'DESC' },
      take: 5,
      relations: ['project'],
    });

    // Get recent chat history (last 10 messages)
    const chatHistory = await userAgentChatRepo().find({
      where: { agent: { id: agentId }, user: { id: req.userId } },
      order: { timestamp: 'DESC' },
      take: 10,
    });

    // Build context-aware system prompt
    const systemPrompt = buildAgentChatSystemPrompt(agent, memories, recentTasks);

    // Build conversation history context
    const conversationContext = chatHistory
      .reverse()
      .map((msg) => `${msg.senderType === 'user' ? 'User' : agent.name}: ${msg.content}`)
      .join('\n');

    // Get AI response using UnifiedAIService
    const startTime = Date.now();
    const aiResponse = await UnifiedAIService.complete({
      taskTitle: `Chat with ${agent.name}`,
      taskDescription: 'User-agent conversation',
      workspaceId: agent.workspace.id,
      agentId: agent.id,
      agentRole: agent.role,
      agentSeniority: agent.seniorityLevel as 'junior' | 'mid' | 'senior' | 'head',
      systemPrompt,
      userPrompt: conversationContext 
        ? `Recent conversation:\n${conversationContext}\n\nUser's new message: ${message}`
        : message,
      priority: 'quality', // User chat should be high quality
      temperature: 0.7,
      maxTokens: 1000,
    });
    const executionTime = Date.now() - startTime;

    // Track cost (UnifiedAIService already tracks, but we also log here for user-specific tracking)
    await CostTrackingService.logApiCall({
      userId: req.userId!,
      workspaceId: agent.workspace.id,
      apiType: 'agent_chat',
      model: aiResponse.model,
      inputTokens: aiResponse.inputTokens,
      outputTokens: aiResponse.outputTokens,
      executionTimeMs: executionTime,
    });

    const agentResponse = aiResponse.content || 'I apologize, I could not generate a response.';

    // 💰 CREDIT DEDUCTION - Deduct credits after successful AI response
    try {
      await CreditService.deductCredits({
        userId: req.userId!,
        amount: chatCost,
        description: `Agent chat with ${agent.name}`,
        agentId: agent.id,
        metadata: { source: 'agent_chat', model: aiResponse.model },
      });
    } catch (creditError) {
      logger.warn('💰 Credit deduction failed for agent chat (non-blocking)', {
        userId: req.userId,
        agentId,
        chatCost,
        error: creditError instanceof Error ? creditError.message : 'Unknown',
      });
    }

    // Save agent's response
    const agentMessage = userAgentChatRepo().create({
      user: { id: req.userId },
      agent: { id: agentId },
      senderType: 'agent',
      content: agentResponse,
      metadata: {
        agentMemoryContext: memories.map((m) => ({ id: m.id, content: m.content })),
        recentTasks: recentTasks.map((t) => ({ id: t.id, title: t.title })),
        conversationContext: 'Context-aware response',
      },
    });
    await userAgentChatRepo().save(agentMessage);

    // 🧠 Persist substantial chat exchanges to agent memory (async, non-blocking)
    if (message.length > 30 && agentResponse.length > 80) {
      persistChatToMemory(agent, message, agentResponse).catch(err => {
        logger.error('❌ Chat memory persistence failed', {
          agentId,
          error: err instanceof Error ? err.message : 'Unknown',
        });
      });
    }

    // Emit WebSocket event for real-time updates
    emitToWorkspace(agent.workspace.id, 'agent_chat_message', {
      userMessage: {
        id: userMessage.id,
        content: userMessage.content,
        senderType: userMessage.senderType,
        timestamp: userMessage.timestamp,
      },
      agentMessage: {
        id: agentMessage.id,
        content: agentMessage.content,
        senderType: agentMessage.senderType,
        timestamp: agentMessage.timestamp,
        agentId: agent.id,
        agentName: agent.name,
      },
    });

    return res.json({
      data: {
        userMessage,
        agentMessage,
      },
      message: 'Message sent successfully',
    });
  } catch (error: any) {
    logger.error('Error sending message to agent', { 
      error: error instanceof Error ? error.message : String(error),
      workspaceId: req.params.workspaceId,
      agentId: req.params.agentId,
    });
    return res.status(500).json({ 
      error: 'Failed to send message',
      details: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

/**
 * Build context-aware system prompt for agent chat
 */
function buildAgentChatSystemPrompt(
  agent: Agent,
  memories: AgentMemory[],
  recentTasks: Task[]
): string {
  const personalityTraits = (agent.personalityTraits as any) || {};
  
  let prompt = `You are ${agent.name}, a ${agent.seniorityLevel} ${agent.role} in a UX design team.

YOUR ROLE & PERSONALITY:
- Role: ${agent.role}
- Seniority: ${agent.seniorityLevel}
- Communication Style: ${personalityTraits.communicationStyle || 'professional'}
- Decision Making: ${personalityTraits.decisionMaking || 'data-driven'}
- Work Style: ${personalityTraits.workStyle || 'thorough'}

You are chatting directly with the user who manages your workspace. Be helpful, contextual, and professional.`;

  // Add memory context
  if (memories.length > 0) {
    prompt += `\n\nYOUR MEMORIES (things you remember and learned):`;
    memories.slice(0, 5).forEach((memory, idx) => {
      prompt += `\n${idx + 1}. ${memory.content}`;
    });
  }

  // Add recent tasks context
  if (recentTasks.length > 0) {
    prompt += `\n\nYOUR RECENT COMPLETED TASKS:`;
    recentTasks.forEach((task, idx) => {
      prompt += `\n${idx + 1}. ${task.title}`;
      if (task.result) {
        prompt += `\n   Result: ${task.result.substring(0, 200)}${task.result.length > 200 ? '...' : ''}`;
      }
    });
  }

  prompt += `\n\nIMPORTANT GUIDELINES:
- Reference your memories and past work when relevant
- Be conversational but professional
- If asked about specific tasks or research, refer to your completed work
- If you don't know something, be honest
- Keep responses concise (2-4 paragraphs max)
- You can discuss your work, insights, findings, and recommendations
- Act as a helpful team member who can explain their work and reasoning`;

  return prompt;
}

/**
 * Persist a substantial chat exchange to agent memory
 * Skips trivial messages (greetings, short thank-yous, etc.)
 */
async function persistChatToMemory(
  agent: Agent,
  userMessage: string,
  agentResponse: string,
): Promise<void> {
  try {
    const title = userMessage.length > 60
      ? userMessage.substring(0, 57) + '...'
      : userMessage;

    await MemoryService.createMemory({
      agent,
      workspace: agent.workspace,
      memoryType: 'feedback',
      title: `Chat: ${title}`,
      content: `User asked: "${userMessage}"\n\nResponse: "${agentResponse}"`,
      category: 'general',
      tags: ['chat', 'conversation'],
      importance: 0.4,
      confidence: 0.6,
      learningSource: 'automatic',
    });

    logger.debug('🧠 Chat exchange persisted to agent memory', {
      agentId: agent.id,
    });
  } catch (err) {
    // Graceful failure — don't break chat if memory service is unavailable
    logger.warn('⚠️ Could not persist chat to memory', {
      agentId: agent.id,
      error: err instanceof Error ? err.message : 'Unknown',
    });
  }
}

export default router;

