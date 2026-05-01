import { apiClient } from './client';
import { CardType } from '@/types/chat';

export interface AgentSummary {
  id: string;
  name: string;
  role: string;
  color: string;
  status: 'idle' | 'active' | 'complete';
}

export interface SessionSummary {
  id: string;
  name: string;
  lastMessage: string | null;
  messageCount: number;
  agentCount: number;
  updatedAt: string;
  createdAt: string;
}

export interface Session extends SessionSummary {
  workspaceId?: string;
  agents: AgentSummary[];
  welcomeMessage: string | null;
}

export interface Message {
  id: string;
  senderType: 'user' | 'agent' | 'system';
  content: string;
  cardType: CardType | null;
  cardData: Record<string, unknown> | null;
  agentName: string | null;
  agentRole: string | null;
  agentId: string | null;
  mentions: {
    agents: Array<{ agentId: string; agentName: string }>;
    projects: Array<{ projectId: string; projectName: string }>;
  } | null;
  status: 'streaming' | 'complete' | 'error' | null;
  timestamp: string;
  deliverableGroupId: string | null;
  deliverableSequence: number | null;
}

export interface SessionWithMessages extends Session {
  recentMessages: Message[];
}

export interface MessagesResponse {
  messages: Message[];
  hasMore: boolean;
  nextCursor: string | null;
}

export interface SendMessagePayload {
  content: string;
  mentions?: {
    agents: Array<{ agentId: string; agentName: string }>;
    projects: Array<{ projectId: string; projectName: string }>;
  };
  targetAgentIds?: string[];
  referencedProjectIds?: string[];
  skipClarification?: boolean;
  gaContext?: boolean;
  jiraContext?: boolean;
  metaAdsContext?: boolean;
  narrowScope?: boolean;
  targetCardType?: string;
  displayContent?: string;
}

export interface SendMessageResponse {
  userMessage: Message;
  estimatedResponseTime: number;
  clarification?: string;
}

/**
 * List all chat sessions for the authenticated user
 */
export const getSessions = async (): Promise<SessionSummary[]> => {
  const response = await apiClient.get('/api/sessions');
  return response.data.sessions;
};

/**
 * Create a new chat session
 */
export const createSession = async (data: {
  name: string;
  idea?: string;
  description?: string;
}): Promise<Session> => {
  const response = await apiClient.post('/api/sessions', data);
  return response.data.session;
};

/**
 * Get session details + recent messages
 */
export const getSession = async (sessionId: string): Promise<SessionWithMessages> => {
  const response = await apiClient.get(`/api/sessions/${sessionId}`);
  return response.data.session;
};

/**
 * Get paginated message history for a session
 */
export const getMessages = async (
  sessionId: string,
  limit = 50,
  before?: string
): Promise<MessagesResponse> => {
  const params: Record<string, string | number> = { limit };
  if (before) params.before = before;
  const response = await apiClient.get(`/api/sessions/${sessionId}/messages`, { params });
  return response.data;
};

/**
 * Send a message to a session (agent responses arrive via WebSocket)
 */
export const sendMessage = async (
  sessionId: string,
  payload: SendMessagePayload
): Promise<SendMessageResponse> => {
  const response = await apiClient.post(`/api/sessions/${sessionId}/messages`, payload);
  return response.data;
};

/**
 * Update card data (user edits a result card)
 */
export const updateCard = async (
  sessionId: string,
  messageId: string,
  cardData: Record<string, unknown>
): Promise<Message> => {
  const response = await apiClient.patch(
    `/api/sessions/${sessionId}/messages/${messageId}/card`,
    { cardData }
  );
  return response.data.message;
};

/**
 * Export a result card as a document
 */
export const exportCard = async (
  sessionId: string,
  messageId: string,
  format: 'pdf' | 'markdown' | 'csv'
): Promise<Blob> => {
  const response = await apiClient.post(
    `/api/sessions/${sessionId}/messages/${messageId}/export`,
    { format },
    { responseType: 'blob' }
  );
  return response.data;
};

/**
 * Generate a shareable link for a result card
 */
export const shareCard = async (
  sessionId: string,
  messageId: string
): Promise<{ shareUrl: string; expiresAt: string | null }> => {
  const response = await apiClient.post(
    `/api/sessions/${sessionId}/messages/${messageId}/share`
  );
  return response.data;
};

// ---------------------------------------------------------------------------
// Public (unauthenticated) types & fetchers
// ---------------------------------------------------------------------------

export interface SharedCardData {
  id: string;
  cardType: string;
  cardData: any;
  content: string;
  agentName: string;
  agentRole: string;
  createdAt: string;
  sessionTitle: string;
}

export interface SharedSessionData {
  sessionTitle: string;
  createdAt: string;
  cards: Array<{
    cardType: string;
    cardData: any;
    agentName: string;
    agentRole: string;
  }>;
}

/**
 * Fetch a publicly shared card by its share token.
 * This is a PUBLIC endpoint — no auth headers are sent.
 */
export const getPublicCard = async (token: string): Promise<SharedCardData | null> => {
  try {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.emotix.co';
    const response = await fetch(`${apiUrl}/api/sessions/public/${token}`);
    if (!response.ok) return null;
    return response.json();
  } catch {
    return null;
  }
};

/**
 * Fetch a publicly shared session by its share token.
 * This is a PUBLIC endpoint — no auth headers are sent.
 */
export const getPublicSession = async (token: string): Promise<SharedSessionData | null> => {
  try {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.emotix.co';
    const response = await fetch(`${apiUrl}/api/sessions/public/session/${token}`);
    if (!response.ok) return null;
    return response.json();
  } catch {
    return null;
  }
};

// ---------------------------------------------------------------------------
// Session-level export & share
// ---------------------------------------------------------------------------

/**
 * Export an entire session as PDF or Markdown
 */
export const exportSession = async (
  sessionId: string,
  format: 'pdf' | 'markdown'
): Promise<Blob> => {
  const response = await apiClient.post(
    `/api/sessions/${sessionId}/export`,
    { format },
    { responseType: 'blob' }
  );
  return response.data;
};

/**
 * Enable or disable public sharing for a session
 */
export const shareSession = async (
  sessionId: string,
  enable: boolean = true
): Promise<{ shareUrl: string; shareToken: string; isPublic: boolean }> => {
  const response = await apiClient.post(
    `/api/sessions/${sessionId}/share`,
    { enable }
  );
  return response.data;
};

/**
 * Rename a chat session
 */
export const renameSession = async (
  sessionId: string,
  name: string
): Promise<{ id: string; name: string; updatedAt: string }> => {
  const response = await apiClient.patch(`/api/sessions/${sessionId}`, { name });
  return response.data;
};

/**
 * Delete a chat session
 */
export const regenerateSuggestions = async (
  sessionId: string
): Promise<void> => {
  await apiClient.post(`/api/sessions/${sessionId}/suggestions`);
};

export const deleteSession = async (
  sessionId: string
): Promise<{ success: boolean }> => {
  const response = await apiClient.delete(`/api/sessions/${sessionId}`);
  return response.data;
};
