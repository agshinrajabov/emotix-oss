import { apiClient } from './client';

export interface ChatMessage {
  id: string;
  content: string;
  senderType: 'user' | 'agent';
  timestamp: Date;
  metadata?: {
    agentMemoryContext?: any[];
    recentTasks?: any[];
    conversationContext?: string;
  };
}

export interface AgentContext {
  agent: {
    id: string;
    name: string;
    role: string;
    seniority: string;
    personalityTraits: any;
  };
  memories: Array<{
    id: string;
    content: string;
    importance: number;
    type: string;
    createdAt: Date;
  }>;
  recentTasks: Array<{
    id: string;
    title: string;
    description: string;
    result?: string;
    projectName?: string;
    completedAt: Date;
  }>;
}

/**
 * Get chat history between user and agent
 */
export async function getChatHistory(
  agentId: string,
  limit: number = 50
): Promise<ChatMessage[]> {
  const response = await apiClient.get(`/api/agent-chat/${agentId}/history`, {
    params: { limit },
  });
  return response.data.data;
}

/**
 * Get agent context (memory + recent tasks)
 */
export async function getAgentContext(agentId: string): Promise<AgentContext> {
  const response = await apiClient.get(`/api/agent-chat/${agentId}/context`);
  return response.data.data;
}

/**
 * Send a message to agent
 */
export async function sendMessageToAgent(
  agentId: string,
  message: string
): Promise<{
  userMessage: ChatMessage;
  agentMessage: ChatMessage;
}> {
  const response = await apiClient.post(`/api/agent-chat/${agentId}/message`, {
    message,
  });
  return response.data.data;
}

