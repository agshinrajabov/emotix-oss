import { useEffect, useCallback } from 'react';
import { wsClient } from '@/lib/websocket';
import { useChatStore } from '@/lib/store/chatStore';
import type { Message } from '@/lib/api/sessions';
import type { CardType } from '@/types/chat';

interface SessionCardEvent {
  sessionId: string;
  messageId: string;
  agentId: string;
  agentName: string;
  agentRole: string;
  cardType: CardType | null;
  cardData: Record<string, unknown> | null;
  content: string;
  status: 'streaming' | 'complete' | 'error';
  deliverableGroupId: string | null;
  deliverableSequence: number | null;
}

interface SessionDeliverableProgressEvent {
  sessionId: string;
  agentId: string;
  agentName: string;
  agentRole: string;
  deliverableNumber: number;
  deliverableTotal: number;
  cardType: string;
}

interface SessionAgentStatusEvent {
  sessionId: string;
  agentId: string;
  agentName: string;
  status: 'idle' | 'active' | 'complete';
  currentAction: string | null;
}

interface SessionAgentQueueEvent {
  sessionId: string;
  agents: Array<{ id: string; name: string; role: string; position: number }>;
  totalCount: number;
}

interface SessionIntentEvent {
  sessionId: string;
  messageId: string;
  intentCardMessageId: string;
  integrationId: string;
  integrationName: string;
  integrationDescription: string;
  detectedIntent: string;
  confidence: number;
  actions: Array<{
    label: string;
    actionType: 'connect_integration' | 'generate_copy' | 'dismiss';
  }>;
}

interface SessionCrossProjectEvent {
  sessionId: string;
  referencedProjectId: string;
  referencedProjectName: string;
  crossCardMessageId: string;
  overlap: string;
  sharedInsights: string[];
}

/**
 * Attach socket listeners early (before navigation) to capture events
 * emitted by the backend between sendMessage() and page mount.
 * Returns a cleanup function to detach listeners.
 */
export function attachEarlySocketListeners(sessionId: string): () => void {
  const onAgentQueue = (event: SessionAgentQueueEvent) => {
    if (event.sessionId !== sessionId) return;
    const queue = [...event.agents];
    if (event.totalCount > 1) {
      queue.push({ id: 'synthesis', name: 'Validation', role: 'product_manager', position: event.totalCount + 1 });
    }
    useChatStore.getState().setAgentQueue(queue);
  };

  const onAgentStatus = (event: SessionAgentStatusEvent) => {
    if (event.sessionId !== sessionId) return;
    const s = useChatStore.getState();
    s.setAgentStatus(event.agentId, event.status, event.currentAction);
    s.ensureAgentInQueue({
      id: event.agentId,
      name: event.agentName,
      role: '',
      position: s.agentQueue.length + 1,
    });
    if (event.status === 'complete') {
      s.advanceAgent();
    }
  };

  const onDeliverableProgress = (event: SessionDeliverableProgressEvent) => {
    if (event.sessionId !== sessionId) return;
    const cardLabel = event.cardType.replace(/_/g, ' ');
    useChatStore.getState().setAgentStatus(
      event.agentId,
      'active',
      `Creating ${cardLabel} ${event.deliverableNumber} of ${event.deliverableTotal}…`
    );
  };

  // Market validation progress (052-market-validation-engine)
  // Reuse agent status display to show validation progress
  const onValidationProgress = (event: { sessionId?: string; reportId: string; stage: string; message: string; percentage: number; currentSource?: string; resultsFound?: number }) => {
    if (event.sessionId && event.sessionId !== sessionId) return;
    // Display validation progress through the existing agent status mechanism
    const store = useChatStore.getState();
    const agentId = `validation-${event.reportId}`;
    store.setAgentStatus(agentId, 'active', `${event.message} (${event.percentage}%)`);
  };

  wsClient.on('session:agent_queue', onAgentQueue);
  wsClient.on('session:agent_status', onAgentStatus);
  wsClient.on('session:deliverable_progress', onDeliverableProgress);
  wsClient.on('session:validation-progress', onValidationProgress);

  return () => {
    wsClient.off('session:agent_queue', onAgentQueue);
    wsClient.off('session:agent_status', onAgentStatus);
    wsClient.off('session:deliverable_progress', onDeliverableProgress);
    wsClient.off('session:validation-progress', onValidationProgress);
  };
}

export function useChatSocket(sessionId: string | null) {
  const {
    appendMessage, updateMessage, setAgentStatus, setWsConnected,
    setAgentQueue, ensureAgentInQueue, advanceAgent, setLatestGroup,
    updateSession,
  } = useChatStore();

  const onCardReady = useCallback(
    (event: SessionCardEvent) => {
      if (event.sessionId !== sessionId) return;

      const message: Message = {
        id: event.messageId,
        senderType: 'agent',
        content: event.content,
        cardType: event.cardType,
        cardData: event.cardData,
        agentName: event.agentName,
        agentRole: event.agentRole,
        agentId: event.agentId,
        mentions: null,
        status: event.status,
        timestamp: new Date().toISOString(),
        deliverableGroupId: event.deliverableGroupId ?? null,
        deliverableSequence: event.deliverableSequence ?? null,
      };

      if (event.status === 'streaming') {
        updateMessage(event.messageId, { content: event.content, status: 'streaming' });
      } else {
        appendMessage(message);
        // Track the latest deliverable group for auto-expand behavior
        if (event.deliverableGroupId) {
          setLatestGroup(event.deliverableGroupId);
        }
        // Bump session to top of sidebar
        if (sessionId) {
          updateSession(sessionId, { updatedAt: new Date().toISOString() });
        }
      }
    },
    [sessionId, appendMessage, updateMessage, setLatestGroup, updateSession]
  );

  // Handle card updates (e.g., SVG generated asynchronously for visual cards)
  const onCardUpdated = useCallback(
    (event: { sessionId: string; messageId: string; cardData: Record<string, unknown> }) => {
      if (event.sessionId !== sessionId) return;
      updateMessage(event.messageId, { cardData: event.cardData });
    },
    [sessionId, updateMessage]
  );

  const onAgentStatus = useCallback(
    (event: SessionAgentStatusEvent) => {
      if (event.sessionId !== sessionId) return;
      setAgentStatus(event.agentId, event.status, event.currentAction);

      // If session:agent_queue was missed (race condition on first prompt navigation),
      // dynamically build the queue from incoming status events so ThinkingIndicator
      // can show agent names and the queue strip.
      ensureAgentInQueue({
        id: event.agentId,
        name: event.agentName,
        role: '',
        position: useChatStore.getState().agentQueue.length + 1,
      });

      // When an agent completes, advance to the next one in the queue
      if (event.status === 'complete') {
        advanceAgent();
      }
    },
    [sessionId, setAgentStatus, ensureAgentInQueue, advanceAgent]
  );

  const onAgentQueue = useCallback(
    (event: SessionAgentQueueEvent) => {
      if (event.sessionId !== sessionId) return;
      // Include synthesis step in queue for multi-agent workspaces
      const queue = [...event.agents];
      if (event.totalCount > 1) {
        queue.push({ id: 'synthesis', name: 'Validation', role: 'product_manager', position: event.totalCount + 1 });
      }
      setAgentQueue(queue);
    },
    [sessionId, setAgentQueue]
  );

  const onIntentDetected = useCallback(
    (event: SessionIntentEvent) => {
      if (event.sessionId !== sessionId) return;
      const intentMessage: Message = {
        id: event.intentCardMessageId,
        senderType: 'system',
        content: event.detectedIntent,
        cardType: 'intent_integration',
        cardData: {
          type: 'intent_integration',
          integrationId: event.integrationId,
          integrationName: event.integrationName,
          integrationDescription: event.integrationDescription,
          detectedIntent: event.detectedIntent,
          confidence: event.confidence,
          actions: event.actions,
          agentName: 'System',
          agentRole: 'integration',
          generatedAt: new Date().toISOString(),
          editable: false,
          exportable: false,
        },
        agentName: null,
        agentRole: null,
        agentId: null,
        mentions: null,
        status: 'complete',
        timestamp: new Date().toISOString(),
        deliverableGroupId: null,
        deliverableSequence: null,
      };
      appendMessage(intentMessage);
    },
    [sessionId, appendMessage]
  );

  const onCrossProjectFound = useCallback(
    (event: SessionCrossProjectEvent) => {
      if (event.sessionId !== sessionId) return;
      const crossMessage: Message = {
        id: event.crossCardMessageId,
        senderType: 'system',
        content: event.overlap,
        cardType: 'cross_project_link',
        cardData: {
          type: 'cross_project_link',
          referencedProjectId: event.referencedProjectId,
          referencedProjectName: event.referencedProjectName,
          overlap: event.overlap,
          sharedInsights: event.sharedInsights,
          actions: [
            {
              label: `View in ${event.referencedProjectName}`,
              actionType: 'navigate',
              targetProjectId: event.referencedProjectId,
            },
            {
              label: 'Send this finding there',
              actionType: 'share_finding',
              targetProjectId: event.referencedProjectId,
            },
          ],
          agentName: 'System',
          agentRole: 'cross-project',
          generatedAt: new Date().toISOString(),
          editable: false,
          exportable: true,
        },
        agentName: null,
        agentRole: null,
        agentId: null,
        mentions: null,
        status: 'complete',
        timestamp: new Date().toISOString(),
        deliverableGroupId: null,
        deliverableSequence: null,
      };
      appendMessage(crossMessage);
    },
    [sessionId, appendMessage]
  );

  const onDeliverableProgress = useCallback(
    (event: SessionDeliverableProgressEvent) => {
      if (event.sessionId !== sessionId) return;
      const cardLabel = event.cardType.replace(/_/g, ' ');
      setAgentStatus(
        event.agentId,
        'active',
        `Creating ${cardLabel} ${event.deliverableNumber} of ${event.deliverableTotal}…`
      );
    },
    [sessionId, setAgentStatus]
  );

  const onChainComplete = useCallback(
    (event: { sessionId: string }) => {
      if (event.sessionId !== sessionId) return;
      // Definitively stop loading — all agents (including synthesis) are done.
      useChatStore.getState().setIsLoading(false);
    },
    [sessionId]
  );

  const onSuggestions = useCallback(
    (event: { sessionId: string; suggestions: Array<{ id: string; text: string; rationale: string; category?: string }>; roundNumber: number }) => {
      if (event.sessionId !== sessionId) return;
      useChatStore.getState().setSuggestions(event.suggestions);
    },
    [sessionId]
  );

  const onPartialResults = useCallback(
    (event: { sessionId: string; completedAgents: string[]; failedAgents: { name: string; error: string }[]; synthesisAvailable: boolean }) => {
      if (event.sessionId !== sessionId) return;
      useChatStore.getState().setPartialResults({
        completedAgents: event.completedAgents,
        failedAgents: event.failedAgents,
      });
    },
    [sessionId]
  );

  const onRegenerate = useCallback(
    (event: { sessionId: string }) => {
      if (event.sessionId !== sessionId) return;
      // Clear all agent cards from UI — backend will re-dispatch with fresh output
      useChatStore.getState().clearAgentMessages();
    },
    [sessionId]
  );

  // Track WebSocket connection state
  const onConnect = useCallback(() => setWsConnected(true), [setWsConnected]);
  const onDisconnect = useCallback(() => setWsConnected(false), [setWsConnected]);

  useEffect(() => {
    if (!sessionId) return;

    wsClient.on('session:card_ready', onCardReady);
    wsClient.on('session:card_updated', onCardUpdated);
    wsClient.on('session:agent_status', onAgentStatus);
    wsClient.on('session:agent_queue', onAgentQueue);
    wsClient.on('session:chain_complete', onChainComplete);
    wsClient.on('session:intent_detected', onIntentDetected);
    wsClient.on('session:cross_project_found', onCrossProjectFound);
    wsClient.on('session:deliverable_progress', onDeliverableProgress);
    wsClient.on('session:regenerate', onRegenerate);
    wsClient.on('session:partial_results', onPartialResults);
    wsClient.on('session:suggestions', onSuggestions);
    wsClient.on('connect', onConnect);
    wsClient.on('disconnect', onDisconnect);

    // Set initial state
    setWsConnected(wsClient.isConnected());

    return () => {
      wsClient.off('session:card_ready', onCardReady);
      wsClient.off('session:card_updated', onCardUpdated);
      wsClient.off('session:agent_status', onAgentStatus);
      wsClient.off('session:agent_queue', onAgentQueue);
      wsClient.off('session:chain_complete', onChainComplete);
      wsClient.off('session:intent_detected', onIntentDetected);
      wsClient.off('session:cross_project_found', onCrossProjectFound);
      wsClient.off('session:deliverable_progress', onDeliverableProgress);
      wsClient.off('session:regenerate', onRegenerate);
      wsClient.off('session:partial_results', onPartialResults);
      wsClient.off('session:suggestions', onSuggestions);
      wsClient.off('connect', onConnect);
      wsClient.off('disconnect', onDisconnect);
    };
  }, [sessionId, onCardReady, onCardUpdated, onAgentStatus, onAgentQueue, onChainComplete, onSuggestions, onIntentDetected, onCrossProjectFound, onDeliverableProgress, onRegenerate, onPartialResults, onConnect, onDisconnect, setWsConnected]);
}
