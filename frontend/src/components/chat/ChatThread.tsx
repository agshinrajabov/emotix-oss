'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, ChevronUp, WifiOff, Info, BarChart3, SquareKanban, Megaphone, Bot, Hash } from 'lucide-react';
import { InlineSpinner, AgentThinkingDots } from '@/components/loading';
import { useChatStore } from '@/lib/store/chatStore';
import { useChatSocket } from '@/lib/hooks/useChatSocket';
import { getMessages } from '@/lib/api/sessions';
import dynamic from 'next/dynamic';

// T009: Lazy-load card components — most sessions use only 2-3 types
const CardSkeleton = () => (
  <div className="animate-pulse rounded-xl bg-[var(--whisper)] h-48 w-full" />
);
const CompetitorCard = dynamic(() => import('./cards/CompetitorCard').then(m => ({ default: m.CompetitorCard })), { loading: CardSkeleton });
const MarketCard = dynamic(() => import('./cards/MarketCard').then(m => ({ default: m.MarketCard })), { loading: CardSkeleton });
const IntentCard = dynamic(() => import('./cards/IntentCard').then(m => ({ default: m.IntentCard })), { loading: CardSkeleton });
const CrossProjectCard = dynamic(() => import('./cards/CrossProjectCard').then(m => ({ default: m.CrossProjectCard })), { loading: CardSkeleton });
const PersonaCard = dynamic(() => import('./cards/PersonaCard').then(m => ({ default: m.PersonaCard })), { loading: CardSkeleton });
const StrategyCard = dynamic(() => import('./cards/StrategyCard').then(m => ({ default: m.StrategyCard })), { loading: CardSkeleton });
const GenericResultCard = dynamic(() => import('./cards/GenericResultCard').then(m => ({ default: m.GenericResultCard })), { loading: CardSkeleton });
const SynthesisCard = dynamic(() => import('./cards/SynthesisCard').then(m => ({ default: m.SynthesisCard })), { loading: CardSkeleton });
const SwotCard = dynamic(() => import('./cards/SwotCard').then(m => ({ default: m.SwotCard })), { loading: CardSkeleton });
const JourneyMapCard = dynamic(() => import('./cards/JourneyMapCard').then(m => ({ default: m.JourneyMapCard })), { loading: CardSkeleton });
const ChartCard = dynamic(() => import('./cards/ChartCard').then(m => ({ default: m.ChartCard })), { loading: CardSkeleton });
const WireframeCard = dynamic(() => import('./cards/WireframeCard').then(m => ({ default: m.WireframeCard })), { loading: CardSkeleton });
const FlowchartCard = dynamic(() => import('./cards/FlowchartCard').then(m => ({ default: m.FlowchartCard })), { loading: CardSkeleton });
const ErdCard = dynamic(() => import('./cards/ErdCard').then(m => ({ default: m.ErdCard })), { loading: CardSkeleton });
const ComparisonMatrixCard = dynamic(() => import('./cards/ComparisonMatrixCard').then(m => ({ default: m.ComparisonMatrixCard })), { loading: CardSkeleton });
const ValidationScorecardCard = dynamic(() => import('./cards/ValidationScorecardCard').then(m => ({ default: m.ValidationScorecardCard })), { loading: CardSkeleton });
const MonetizationCard = dynamic(() => import('./cards/MonetizationCard').then(m => ({ default: m.MonetizationCard })), { loading: CardSkeleton });
const BusinessModelCanvasCard = dynamic(() => import('./cards/BusinessModelCanvasCard').then(m => ({ default: m.BusinessModelCanvasCard })), { loading: CardSkeleton });
const ValidationReportCard = dynamic(() => import('./cards/ValidationReportCard').then(m => ({ default: m.ValidationReportCard })), { loading: CardSkeleton });
import { AgentDeliverableGroup } from './AgentDeliverableGroup';
import type { Message } from '@/lib/api/sessions';

interface ChatThreadProps {
  sessionId: string;
  onAgentMention?: (agentName: string, agentId: string) => void;
  onPromptSelect?: (text: string) => void;
}

interface DeliverableGroup {
  groupId: string;
  messages: Message[];
  agentName: string;
  agentRole: string;
}

type GroupedItem = Message | DeliverableGroup;

function groupMessagesByDeliverable(messages: Message[]): GroupedItem[] {
  const result: GroupedItem[] = [];
  const groupMap = new Map<string, Message[]>();
  const groupOrder: string[] = [];

  for (const msg of messages) {
    if (msg.deliverableGroupId) {
      if (!groupMap.has(msg.deliverableGroupId)) {
        groupMap.set(msg.deliverableGroupId, []);
        groupOrder.push(msg.deliverableGroupId);
      }
      groupMap.get(msg.deliverableGroupId)!.push(msg);
    }
  }

  // Track which group IDs we've already emitted
  const emittedGroups = new Set<string>();

  for (const msg of messages) {
    if (msg.deliverableGroupId) {
      if (!emittedGroups.has(msg.deliverableGroupId)) {
        emittedGroups.add(msg.deliverableGroupId);
        const grouped = groupMap.get(msg.deliverableGroupId)!;
        // Sort by sequence
        grouped.sort((a, b) => (a.deliverableSequence ?? 0) - (b.deliverableSequence ?? 0));
        result.push({
          groupId: msg.deliverableGroupId,
          messages: grouped,
          agentName: grouped[0].agentName ?? 'Agent',
          agentRole: grouped[0].agentRole ?? '',
        });
      }
      // Skip individual messages that are in a group
    } else {
      result.push(msg);
    }
  }

  return result;
}

const STARTER_PROMPTS = [
  'B2B invoice tool for freelancers',
  'AI-powered fitness coaching app',
  'Marketplace for local food producers',
];

export function ChatThread({ sessionId, onAgentMention, onPromptSelect }: ChatThreadProps) {
  const { messages, hasMore, nextCursor, prependMessages, setPagination, wsConnected, isLoading, agentStatuses, agentQueue, currentAgentIndex, toggleCard, manuallyCollapsed } = useChatStore();
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Subscribe to WebSocket events
  useChatSocket(sessionId);

  // Scroll to a specific card by message ID (for cross-reference navigation)
  const scrollToMessage = useCallback((messageId: string) => {
    // Auto-expand the card if collapsed
    if (manuallyCollapsed.has(messageId)) {
      toggleCard(messageId);
    }
    // Find and scroll to the element
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-message-id="${messageId}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        // Temporary highlight pulse
        el.classList.add('card-highlight-pulse');
        setTimeout(() => el.classList.remove('card-highlight-pulse'), 2000);
      }
    });
  }, [manuallyCollapsed, toggleCard]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);


  // Load earlier messages
  const handleLoadMore = useCallback(async () => {
    if (isLoadingMore || !hasMore || !nextCursor) return;
    setIsLoadingMore(true);
    const container = scrollContainerRef.current;
    const prevScrollHeight = container?.scrollHeight ?? 0;
    try {
      const data = await getMessages(sessionId, 50, nextCursor);
      prependMessages(data.messages);
      setPagination(data.hasMore, data.nextCursor);
      // Preserve scroll position after prepending
      requestAnimationFrame(() => {
        if (container) {
          container.scrollTop = container.scrollHeight - prevScrollHeight;
        }
      });
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, hasMore, nextCursor, sessionId, prependMessages, setPagination]);

  if (messages.length === 0) {
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 40,
        }}
      >
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 16,
            background: 'linear-gradient(135deg, rgba(97,114,243,0.12) 0%, rgba(97,114,243,0.06) 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 20,
          }}
        >
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"
              stroke="var(--accent)"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <h3 style={{ fontSize: 20, fontWeight: 600, color: 'var(--ink)', marginBottom: 8, letterSpacing: '-0.02em' }}>
          What are you building?
        </h3>
        <p style={{ fontSize: 14, color: 'var(--stone)', textAlign: 'center', maxWidth: 380, lineHeight: 1.6 }}>
          Describe your startup idea. Your AI agents will research competitors, analyze the market, and provide strategic insights.
        </p>

        {/* Starter prompt chips */}
        {onPromptSelect && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 20 }}>
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                onClick={() => onPromptSelect(prompt)}
                style={{
                  padding: '8px 16px',
                  borderRadius: 20,
                  border: '1px solid var(--whisper)',
                  backgroundColor: 'var(--paper)',
                  color: 'var(--stone)',
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'border-color 0.15s, color 0.15s',
                  fontFamily: 'inherit',
                }}
              >
                {prompt}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={scrollContainerRef}
      role="log"
      aria-label="Chat messages"
      style={{
        flex: 1,
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          maxWidth: 720,
          width: '100%',
          margin: '0 auto',
          padding: '24px 24px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {/* Connection-lost banner */}
        <AnimatePresence>
          {!wsConnected && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '8px 16px',
                borderRadius: 10,
                backgroundColor: 'rgba(245, 158, 11, 0.1)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                color: 'var(--warning)',
                fontSize: 13,
                fontWeight: 500,
                marginBottom: 8,
              }}
            >
              <WifiOff size={14} />
              Reconnecting...
            </motion.div>
          )}
        </AnimatePresence>

        {/* Load earlier messages */}
        {hasMore && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '8px 0 16px' }}>
            <button
              onClick={handleLoadMore}
              disabled={isLoadingMore}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 16px',
                borderRadius: 20,
                border: '1px solid var(--whisper)',
                backgroundColor: 'var(--paper)',
                color: 'var(--stone)',
                fontSize: 13,
                fontWeight: 500,
                cursor: isLoadingMore ? 'default' : 'pointer',
                transition: 'border-color 0.15s, color 0.15s',
              }}
            >
              {isLoadingMore ? (
                <InlineSpinner size="sm" />
              ) : (
                <ChevronUp size={14} />
              )}
              {isLoadingMore ? 'Loading...' : 'Load earlier messages'}
            </button>
          </div>
        )}

        <AnimatePresence initial={false}>
          {groupMessagesByDeliverable(
            messages.filter((m) => {
              // Filter out old "Regenerate" user messages from pre-fix sessions
              if (m.senderType === 'user' && m.content) {
                const t = m.content.trim().toLowerCase();
                if (t.split(/\s+/).length <= 3 && /^(regenerat|redo|start\s*over|try\s*again|re-?do|re-?generate|re-?run)/.test(t)) {
                  return false;
                }
              }
              return true;
            })
          ).map((item) => {
            if ('groupId' in item) {
              // Grouped deliverables from the same agent
              return (
                <AgentDeliverableGroup
                  key={item.groupId}
                  messages={item.messages}
                  agentName={item.agentName}
                  agentRole={item.agentRole}
                  renderCard={(msg) => (
                    <AgentCardRow
                      message={msg}
                      sessionId={sessionId}
                      onAgentMention={onAgentMention}
                      onScrollToCard={scrollToMessage}
                    />
                  )}
                />
              );
            }
            // Single message (no group)
            return (
              <MessageRow
                key={item.id}
                message={item}
                sessionId={sessionId}
                onAgentMention={onAgentMention}
                onScrollToCard={scrollToMessage}
              />
            );
          })}
        </AnimatePresence>

        {/* Thinking indicator — shown while agents are processing.
            Show if isLoading OR if there are active/pending agents in the queue.
            This ensures the indicator stays visible even if the safety timeout fires early. */}
        <AnimatePresence>
          {(isLoading || (agentQueue.length > 0 && currentAgentIndex < agentQueue.length && Object.values(agentStatuses).some(s => s.status === 'active'))) && (
            <ThinkingIndicator
              agentStatuses={agentStatuses}
              agentQueue={agentQueue}
              currentAgentIndex={currentAgentIndex}
            />
          )}
        </AnimatePresence>

        <div ref={bottomRef} />
      </div>
    </div>
  );
}

// ---- Message row dispatcher ----

function MessageRow({
  message,
  sessionId,
  onAgentMention,
  onScrollToCard,
}: {
  message: Message;
  sessionId: string;
  onAgentMention?: (agentName: string, agentId: string) => void;
  onScrollToCard?: (messageId: string) => void;
}) {
  if (message.senderType === 'user') {
    return <UserMessage message={message} />;
  }

  if (message.senderType === 'system') {
    return <SystemMessage message={message} />;
  }

  return (
    <AgentCardRow
      message={message}
      sessionId={sessionId}
      onAgentMention={onAgentMention}
      onScrollToCard={onScrollToCard}
    />
  );
}

/** Strip injected integration context prefix (GA, Jira, Meta) from user messages for display */
function stripIntegrationContext(content: string): string {
  if (!content.startsWith('[Google Analytics Context') && !content.startsWith('[Jira Context') && !content.startsWith('[Meta Ads Context')) return content;
  const separatorIdx = content.indexOf('\n---\n');
  if (separatorIdx === -1) return content;
  return content.slice(separatorIdx + 5).trim();
}

/** Detect integration tags from message content prefix */
function detectIntegrationTags(content: string): Array<{ type: string; label: string; color: string; icon: React.ReactNode }> {
  const tags: Array<{ type: string; label: string; color: string; icon: React.ReactNode }> = [];

  if (content.startsWith('[Google Analytics Context')) {
    const match = content.match(/\[Google Analytics Context[^]]*?([A-Za-z0-9 \-]+?)(?:,|\])/);
    tags.push({ type: 'ga', label: match?.[1]?.trim() || 'Analytics', color: '#f59e0b', icon: <BarChart3 size={10} /> });
  }
  if (content.startsWith('[Jira Context')) {
    const match = content.match(/Project:\s*(\w+)/);
    tags.push({ type: 'jira', label: match?.[1] || 'Jira', color: '#0052CC', icon: <SquareKanban size={10} /> });
  }
  if (content.startsWith('[Meta Ads Context')) {
    const match = content.match(/Account:\s*([^]]+)/);
    tags.push({ type: 'meta', label: match?.[1]?.trim() || 'Meta Ads', color: '#0081fb', icon: <Megaphone size={10} /> });
  }

  // Also detect @agent mentions from message mentions field
  return tags;
}

function UserMessage({ message }: { message: Message }) {
  const displayContent = stripIntegrationContext(message.content);
  const integrationTags = detectIntegrationTags(message.content);

  // Add agent mentions as tags
  const mentions = message.mentions as { agents?: Array<{ agentName: string }>; projects?: Array<{ projectName: string }> } | null;
  if (mentions?.agents) {
    for (const a of mentions.agents) {
      integrationTags.push({ type: `agent-${a.agentName}`, label: a.agentName, color: '#6172f3', icon: <Bot size={10} /> });
    }
  }
  if (mentions?.projects) {
    for (const p of mentions.projects) {
      integrationTags.push({ type: `project-${p.projectName}`, label: p.projectName, color: '#10b981', icon: <Hash size={10} /> });
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      style={{
        display: 'flex',
        justifyContent: 'flex-end',
        padding: '8px 0',
      }}
    >
      <div
        style={{
          maxWidth: '80%',
          display: 'flex',
          gap: 10,
          flexDirection: 'row-reverse',
          alignItems: 'flex-start',
        }}
      >
        {/* Avatar */}
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: '50%',
            backgroundColor: 'var(--accent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <User size={14} color="#fff" />
        </div>

        {/* Message */}
        <div
          style={{
            backgroundColor: 'var(--accent)',
            color: '#ffffff',
            borderRadius: '20px 20px 4px 20px',
            padding: '10px 16px',
            fontSize: 14,
            lineHeight: 1.6,
            wordBreak: 'break-word',
          }}
        >
          {integrationTags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
              {integrationTags.map((tag) => (
                <span
                  key={tag.type}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    padding: '1px 7px 1px 5px',
                    borderRadius: 8,
                    backgroundColor: 'rgba(255, 255, 255, 0.2)',
                    fontSize: 11,
                    fontWeight: 600,
                    lineHeight: '18px',
                  }}
                >
                  {tag.icon}
                  {tag.label}
                </span>
              ))}
            </div>
          )}
          {renderMentionTokens(displayContent)}
        </div>
      </div>
    </motion.div>
  );
}

function SystemMessage({ message }: { message: Message }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      style={{
        display: 'flex',
        justifyContent: 'flex-start',
        padding: '8px 0',
      }}
    >
      <div style={{ maxWidth: '80%', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: '50%',
            backgroundColor: 'var(--whisper)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Info size={14} style={{ color: 'var(--stone)' }} />
        </div>
        <div
          style={{
            backgroundColor: 'var(--whisper)',
            color: 'var(--ink)',
            borderRadius: '20px 20px 20px 4px',
            padding: '10px 16px',
            fontSize: 14,
            lineHeight: 1.6,
            wordBreak: 'break-word',
          }}
        >
          {message.content}
        </div>
      </div>
    </motion.div>
  );
}

function AgentCardRow({
  message,
  sessionId,
  onAgentMention,
  onScrollToCard,
}: {
  message: Message;
  sessionId: string;
  onAgentMention?: (agentName: string, agentId: string) => void;
  onScrollToCard?: (messageId: string) => void;
}) {
  const agentName = message.agentName ?? 'Agent';
  const agentRole = message.agentRole ?? '';
  const agentId = message.agentId ?? null;

  const commonProps = {
    messageId: message.id,
    sessionId,
    status: message.status,
    agentColor: undefined,
    agentId,
    onAgentMention,
  };

  switch (message.cardType) {
    // agent_summary is rendered inside AgentDeliverableGroup — no standalone card
    case 'agent_summary':
      return null;
    case 'competitor_landscape': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <CompetitorCard
            {...commonProps}
            data={{ ...cardData, agentName, agentRole }}
          />
        </motion.div>
      );
    }
    case 'market_data': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <MarketCard
            {...commonProps}
            data={{ ...cardData, agentName, agentRole }}
          />
        </motion.div>
      );
    }
    case 'intent_integration': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <IntentCard
            {...commonProps}
            data={{ ...cardData, agentName, agentRole }}
          />
        </motion.div>
      );
    }
    case 'cross_project_link': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <CrossProjectCard
            {...commonProps}
            data={{ ...cardData, agentName, agentRole }}
          />
        </motion.div>
      );
    }
    case 'persona_profile': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <PersonaCard
            {...commonProps}
            data={{ ...cardData, agentName, agentRole }}
          />
        </motion.div>
      );
    }
    case 'strategy_insight': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <StrategyCard
            {...commonProps}
            data={{ ...cardData, agentName, agentRole }}
          />
        </motion.div>
      );
    }
    case 'pm_synthesis': {
      const cardData = message.cardData as any;
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <SynthesisCard
            {...commonProps}
            content={message.content}
            data={cardData}
          />
        </motion.div>
      );
    }
    case 'swot_analysis': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <SwotCard {...commonProps} data={{ ...cardData, agentName, agentRole }} />
        </motion.div>
      );
    }
    case 'journey_map': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <JourneyMapCard {...commonProps} data={{ ...cardData, agentName, agentRole }} />
        </motion.div>
      );
    }
    case 'data_chart': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <ChartCard {...commonProps} data={{ ...cardData, agentName, agentRole }} />
        </motion.div>
      );
    }
    case 'wireframe': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <WireframeCard {...commonProps} data={{ ...cardData, agentName, agentRole }} />
        </motion.div>
      );
    }
    case 'flowchart': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <FlowchartCard {...commonProps} data={{ ...cardData, agentName, agentRole }} />
        </motion.div>
      );
    }
    case 'erd_diagram': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <ErdCard {...commonProps} data={{ ...cardData, agentName, agentRole }} />
        </motion.div>
      );
    }
    case 'comparison_matrix': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <ComparisonMatrixCard {...commonProps} data={{ ...cardData, agentName, agentRole }} />
        </motion.div>
      );
    }
    case 'monetization_analysis': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <MonetizationCard {...commonProps} data={{ ...cardData, agentName, agentRole }} />
        </motion.div>
      );
    }
    case 'product_validation': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <ValidationScorecardCard {...commonProps} data={{ ...cardData, agentName, agentRole }} onScrollToCard={onScrollToCard} />
        </motion.div>
      );
    }
    case 'business_model_canvas': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a business model canvas deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <BusinessModelCanvasCard {...commonProps} data={{ ...cardData, agentName, agentRole }} />
        </motion.div>
      );
    }
    case 'validation_report': {
      const cardData = message.cardData as any;
      if (!cardData) return (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ padding: '8px 0' }}>
          <GenericResultCard {...commonProps} content={message.content || `${agentName} generated a ${(message.cardType || 'result')} deliverable.`} agentName={agentName} agentRole={agentRole} />
        </motion.div>
      );
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <ValidationReportCard {...commonProps} data={{ ...cardData, agentName, agentRole }} />
        </motion.div>
      );
    }
    default:
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ padding: '8px 0' }}
        >
          <GenericResultCard
            {...commonProps}
            content={message.content}
            agentName={agentName}
            agentRole={agentRole}
          />
        </motion.div>
      );
  }

  // Fallback for null cardData
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      style={{ padding: '8px 0' }}
    >
      <GenericResultCard
        {...commonProps}
        content={message.content}
        agentName={agentName}
        agentRole={agentRole}
      />
    </motion.div>
  );
}

// ---- Thinking indicator (sequential) ----

const AGENT_COLORS = ['#6172f3', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899'];

interface ThinkingIndicatorProps {
  agentStatuses: Record<string, { status: string; currentAction: string | null }>;
  agentQueue: Array<{ id: string; name: string; role: string; position: number }>;
  currentAgentIndex: number;
}

function ThinkingIndicator({ agentStatuses, agentQueue, currentAgentIndex }: ThinkingIndicatorProps) {
  const activeAgent = Object.entries(agentStatuses).find(([, s]) => s.status === 'active');

  // Derive display values from the active agent, or fall back to the current queue position
  let agentId: string | null = null;
  let position: number;
  let total: number;
  let agentColor: string;
  let actionText: string;

  let agentName: string | null = null;

  if (activeAgent) {
    const [id, status] = activeAgent;
    agentId = id;
    const queueAgent = agentQueue.find((a) => a.id === id);
    agentName = queueAgent?.name ?? null;
    position = queueAgent?.position ?? currentAgentIndex + 1;
    total = agentQueue.length;
    agentColor = AGENT_COLORS[(position - 1) % AGENT_COLORS.length];
    actionText = status.currentAction ?? 'Thinking...';
  } else {
    // No agent is 'active' yet (before first event) or between agent transitions
    // Show the next expected agent from the queue, or a generic fallback
    const nextAgent = agentQueue[currentAgentIndex];
    position = nextAgent?.position ?? currentAgentIndex + 1;
    total = agentQueue.length;
    agentColor = AGENT_COLORS[(Math.max(0, currentAgentIndex)) % AGENT_COLORS.length];
    actionText = nextAgent ? `${nextAgent.name} starting…` : 'Preparing agents…';
    agentId = nextAgent?.id ?? null;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '8px 0' }}
    >
      {/* Current agent thinking bubble */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {/* Agent avatar dot */}
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: '50%',
            backgroundColor: `${agentColor}20`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <div style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: agentColor }} />
        </div>

        {/* Thinking bubble with agent name + position badge */}
        <div
          style={{
            backgroundColor: 'var(--paper)',
            border: '1px solid var(--whisper)',
            borderRadius: '16px 16px 16px 4px',
            padding: '8px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          {/* Animated bars */}
          <AgentThinkingDots color={agentColor} />
          <span style={{ fontSize: 12, color: 'var(--stone)', fontWeight: 500 }}>
            {agentName && (
              <span style={{ color: agentColor, fontWeight: 600 }}>{agentName} · </span>
            )}
            {actionText}
          </span>
          {/* Position badge */}
          {total > 1 && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: agentColor,
                backgroundColor: `${agentColor}12`,
                borderRadius: 10,
                padding: '2px 8px',
                whiteSpace: 'nowrap',
              }}
            >
              {position} of {total}
            </span>
          )}
        </div>
      </div>

      {/* Agent queue strip — shows all queued agents as small pills */}
      {total > 1 && (
        <div style={{ display: 'flex', gap: 6, paddingLeft: 38, flexWrap: 'wrap' }}>
          {agentQueue.map((agent, idx) => {
            const isActive = agentId !== null && agent.id === agentId;
            const isComplete = idx < currentAgentIndex;
            const pillColor = AGENT_COLORS[idx % AGENT_COLORS.length];

            return (
              <div
                key={agent.id}
                style={{
                  fontSize: 11,
                  fontWeight: 500,
                  padding: '2px 10px',
                  borderRadius: 12,
                  backgroundColor: isActive ? `${pillColor}18` : isComplete ? `${pillColor}08` : 'transparent',
                  color: isActive ? pillColor : isComplete ? 'var(--stone)' : 'var(--stone)',
                  border: `1px solid ${isActive ? pillColor : isComplete ? 'transparent' : 'var(--whisper)'}`,
                  opacity: isComplete ? 0.6 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                {isComplete && (
                  <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
                    <path d="M3 8l4 4 6-7" stroke={pillColor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
                {agent.name}
              </div>
            );
          })}
        </div>
      )}

      {/* CSS animations */}
      <style>{`
        @keyframes card-highlight {
          0%, 100% { background-color: transparent; }
          25% { background-color: rgba(97, 114, 243, 0.08); }
          75% { background-color: rgba(97, 114, 243, 0.04); }
        }
        .card-highlight-pulse {
          animation: card-highlight 2s ease-in-out;
          border-radius: 8px;
        }
      `}</style>
    </motion.div>
  );
}

// ---- Helpers ----

function renderMentionTokens(text: string, variant: 'user' | 'agent' = 'user') {
  const parts = text.split(/(@\[[^\]]+\]|#\[[^\]]+\])/g);
  return parts.map((part, i) => {
    if (part.startsWith('@[') || part.startsWith('#[')) {
      const display = part.replace(/^[@#]\[([^\]:]+):[^\]]+\]$/, '$1');
      const isAgent = part.startsWith('@');

      if (variant === 'user') {
        // Inside user message bubble (white text on accent bg)
        return (
          <span
            key={i}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
              backgroundColor: 'rgba(255,255,255,0.22)',
              borderRadius: 10,
              padding: '1px 8px 1px 6px',
              fontWeight: 600,
              fontSize: 13,
              verticalAlign: 'baseline',
              lineHeight: '20px',
            }}
          >
            <span style={{ fontSize: 11, opacity: 0.8 }}>{isAgent ? '@' : '#'}</span>
            {display}
          </span>
        );
      }

      // Inside agent message (dark text on light bg)
      return (
        <span
          key={i}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 3,
            backgroundColor: isAgent ? 'rgba(97,114,243,0.1)' : 'rgba(16,185,129,0.1)',
            color: isAgent ? 'var(--accent)' : 'var(--success)',
            borderRadius: 10,
            padding: '1px 8px 1px 6px',
            fontWeight: 600,
            fontSize: 13,
            verticalAlign: 'baseline',
            lineHeight: '20px',
          }}
        >
          <span style={{ fontSize: 11 }}>{isAgent ? '@' : '#'}</span>
          {display}
        </span>
      );
    }
    return part;
  });
}
