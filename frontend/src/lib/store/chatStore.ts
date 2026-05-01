import { create } from 'zustand';
import type { Message, SessionSummary } from '@/lib/api/sessions';

interface AgentStatus {
  status: 'idle' | 'active' | 'complete';
  currentAction: string | null;
}

interface AgentQueueItem {
  id: string;
  name: string;
  role: string;
  position: number;
}

interface ChatStore {
  // Session list (sidebar)
  sessions: SessionSummary[];
  currentSessionId: string | null;

  // Messages for current session
  messages: Message[];
  isLoading: boolean;

  // Pagination
  hasMore: boolean;
  nextCursor: string | null;

  // Agent status (for AgentStrip)
  agentStatuses: Record<string, AgentStatus>;

  // Sequential agent queue tracking
  agentQueue: AgentQueueItem[];
  currentAgentIndex: number;

  // Connection state
  wsConnected: boolean;

  // Expand/collapse state (016-optimize-chat-output)
  latestGroupId: string | null;
  manuallyExpanded: Set<string>;
  manuallyCollapsed: Set<string>;

  // Partial results (032-session-output-quality)
  partialResults: { completedAgents: string[]; failedAgents: { name: string; error: string }[] } | null;

  // Proactive suggestions (046-proactive-suggestions)
  suggestions: Array<{ id: string; text: string; rationale: string; category?: string }>;
  suggestionsVisible: boolean;

  // Actions
  setSessions: (sessions: SessionSummary[]) => void;
  addSession: (session: SessionSummary) => void;
  updateSession: (id: string, patch: Partial<SessionSummary>) => void;
  setCurrentSession: (id: string | null) => void;
  setMessages: (messages: Message[]) => void;
  prependMessages: (messages: Message[]) => void;
  setPagination: (hasMore: boolean, nextCursor: string | null) => void;
  appendMessage: (message: Message) => void;
  replaceMessage: (oldId: string, message: Message) => void;
  removeMessage: (id: string) => void;
  updateMessage: (id: string, patch: Partial<Message>) => void;
  setIsLoading: (loading: boolean) => void;
  setAgentStatus: (agentId: string, status: AgentStatus['status'], action: string | null) => void;
  resetAgentStatuses: () => void;
  setWsConnected: (connected: boolean) => void;
  setAgentQueue: (queue: AgentQueueItem[]) => void;
  ensureAgentInQueue: (agent: AgentQueueItem) => void;
  advanceAgent: () => void;
  // Regenerate
  clearAgentMessages: () => void;
  // Expand/collapse actions (016-optimize-chat-output)
  toggleCard: (messageId: string) => void;
  setLatestGroup: (groupId: string) => void;
  isCardExpanded: (messageId: string, groupId: string | null) => boolean;
  // Partial results (032-session-output-quality)
  setPartialResults: (results: { completedAgents: string[]; failedAgents: { name: string; error: string }[] } | null) => void;
  // Proactive suggestions (046-proactive-suggestions)
  setSuggestions: (suggestions: Array<{ id: string; text: string; rationale: string; category?: string }>) => void;
  clearSuggestions: () => void;
  hideSuggestions: () => void;
  showSuggestions: () => void;
}

export const useChatStore = create<ChatStore>((set, get) => ({
  sessions: [],
  currentSessionId: null,
  messages: [],
  isLoading: false,
  hasMore: false,
  nextCursor: null,
  agentStatuses: {},
  agentQueue: [],
  currentAgentIndex: 0,
  wsConnected: false,
  latestGroupId: null,
  manuallyExpanded: new Set<string>(),
  manuallyCollapsed: new Set<string>(),
  partialResults: null,
  suggestions: [],
  suggestionsVisible: false,

  setSessions: (sessions) => set({ sessions }),

  addSession: (session) =>
    set((state) => ({ sessions: [session, ...state.sessions] })),

  updateSession: (id, patch) =>
    set((state) => {
      const updated = state.sessions.map((s) => (s.id === id ? { ...s, ...patch } : s));
      // Re-sort by updatedAt DESC so recently active sessions float to top
      updated.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      return { sessions: updated };
    }),

  setCurrentSession: (id) =>
    set((state) => {
      // If we're re-setting the same session (e.g. navigating after creation),
      // preserve agentQueue/agentStatuses/isLoading so early WS events aren't lost.
      if (state.currentSessionId === id) {
        return {};
      }
      return {
        currentSessionId: id,
        messages: [],
        agentStatuses: {},
        agentQueue: [],
        currentAgentIndex: 0,
        hasMore: false,
        nextCursor: null,
        latestGroupId: null,
        manuallyExpanded: new Set(),
        manuallyCollapsed: new Set(),
        partialResults: null,
        suggestions: [],
        suggestionsVisible: false,
      };
    }),

  setMessages: (messages) => set({ messages }),

  prependMessages: (older) =>
    set((state) => ({ messages: [...older, ...state.messages] })),

  setPagination: (hasMore, nextCursor) => set({ hasMore, nextCursor }),

  appendMessage: (message) =>
    set((state) => {
      // If message already exists (streaming update), replace it
      const exists = state.messages.some((m) => m.id === message.id);
      if (exists) {
        return {
          messages: state.messages.map((m) =>
            m.id === message.id ? { ...m, ...message } : m
          ),
        };
      }
      return { messages: [...state.messages, message] };
    }),

  replaceMessage: (oldId, message) =>
    set((state) => ({
      messages: state.messages.map((m) => (m.id === oldId ? message : m)),
    })),

  removeMessage: (id) =>
    set((state) => ({
      messages: state.messages.filter((m) => m.id !== id),
    })),

  updateMessage: (id, patch) =>
    set((state) => ({
      messages: state.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    })),

  setIsLoading: (isLoading) => set({ isLoading }),

  setAgentStatus: (agentId, status, currentAction) =>
    set((state) => ({
      agentStatuses: {
        ...state.agentStatuses,
        [agentId]: { status, currentAction },
      },
    })),

  resetAgentStatuses: () => set({ agentStatuses: {} }),

  setWsConnected: (wsConnected) => set({ wsConnected }),

  clearAgentMessages: () =>
    set((state) => ({
      messages: state.messages.filter((m) => m.senderType === 'user'),
      agentStatuses: {},
      agentQueue: [],
      currentAgentIndex: 0,
      latestGroupId: null,
      manuallyExpanded: new Set(),
      manuallyCollapsed: new Set(),
      isLoading: true,
    })),

  setAgentQueue: (queue) => set({ agentQueue: queue, currentAgentIndex: 0 }),

  ensureAgentInQueue: (agent) =>
    set((state) => {
      if (state.agentQueue.some((a) => a.id === agent.id)) return {};
      return { agentQueue: [...state.agentQueue, agent] };
    }),

  advanceAgent: () =>
    set((state) => {
      const nextIndex = state.currentAgentIndex + 1;
      // When all agents (including synthesis) have completed, stop loading.
      // Only consider "all done" if we actually have a queue — if session:agent_queue
      // was missed (race condition on first prompt), don't prematurely stop loading.
      const allDone = state.agentQueue.length > 0 && nextIndex >= state.agentQueue.length;
      return {
        currentAgentIndex: nextIndex,
        isLoading: allDone ? false : state.isLoading,
      };
    }),

  // Expand/collapse actions (016-optimize-chat-output)
  toggleCard: (messageId: string) =>
    set((state) => {
      const newExpanded = new Set(state.manuallyExpanded);
      const newCollapsed = new Set(state.manuallyCollapsed);
      if (newExpanded.has(messageId)) {
        newExpanded.delete(messageId);
        newCollapsed.add(messageId);
      } else if (newCollapsed.has(messageId)) {
        newCollapsed.delete(messageId);
        newExpanded.add(messageId);
      } else {
        // Not in either set — check default state and toggle opposite
        const isInLatestGroup = state.latestGroupId !== null;
        if (isInLatestGroup) {
          // Default is expanded for latest group, so toggling collapses it
          newCollapsed.add(messageId);
        } else {
          // Default is collapsed, so toggling expands it
          newExpanded.add(messageId);
        }
      }
      return { manuallyExpanded: newExpanded, manuallyCollapsed: newCollapsed };
    }),

  setLatestGroup: (groupId: string) =>
    set((state) => {
      if (state.latestGroupId === groupId) return {};
      return { latestGroupId: groupId };
    }),

  isCardExpanded: (messageId: string, groupId: string | null): boolean => {
    const state = get();
    if (state.manuallyExpanded.has(messageId)) return true;
    if (state.manuallyCollapsed.has(messageId)) return false;
    // Default: expanded if in latest group, collapsed otherwise
    return groupId !== null && groupId === state.latestGroupId;
  },
  setPartialResults: (results) => set({ partialResults: results }),
  setSuggestions: (suggestions) => set({ suggestions, suggestionsVisible: true }),
  clearSuggestions: () => set({ suggestions: [], suggestionsVisible: false }),
  hideSuggestions: () => set({ suggestionsVisible: false }),
  showSuggestions: () => set((state) => ({ suggestionsVisible: state.suggestions.length > 0 })),
}));
