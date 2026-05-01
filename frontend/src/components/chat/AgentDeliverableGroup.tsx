'use client';

import { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Layers, Sparkles } from 'lucide-react';
import type { Message } from '@/lib/api/sessions';
import { isAllTechnicalCards } from '@/lib/constants/cardCategories';
import { useChatStore } from '@/lib/store/chatStore';
import { CARD_PREVIEW_CONFIG } from '@/lib/constants/cardPreviewConfig';
import { CompactCardPreview } from './CompactCardPreview';
import { WireframeGroup } from '@/components/wireframes/WireframeGroup';
import { normalizeComponents } from '@/lib/wireframe/normalize';
import type { WireframePage } from '@/types/wireframe';
import { ResultCardShell } from './cards/ResultCardShell';

const AGENT_COLORS = ['#6172f3', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899'];

interface AgentDeliverableGroupProps {
  messages: Message[];
  agentName: string;
  agentRole: string;
  agentColor?: string;
  renderCard: (message: Message) => React.ReactNode;
}

export function AgentDeliverableGroup({
  messages,
  agentName,
  agentRole,
  agentColor,
  renderCard,
}: AgentDeliverableGroupProps) {
  // Store-driven expand/collapse state
  const { latestGroupId, manuallyExpanded, manuallyCollapsed, toggleCard } = useChatStore();

  // Separate summary from other cards + extract groupId
  const { summaryMessage, cardMessages, groupId } = useMemo(() => {
    const sorted = [...messages].sort(
      (a, b) => (a.deliverableSequence ?? 0) - (b.deliverableSequence ?? 0)
    );
    const summary = sorted.find((m) => m.cardType === 'agent_summary');
    const cards = sorted.filter((m) => m.cardType !== 'agent_summary');
    const gId = messages[0]?.deliverableGroupId ?? null;
    return { summaryMessage: summary ?? null, cardMessages: cards, groupId: gId };
  }, [messages]);

  // Determine if this group is all-technical cards
  const isTechnicalGroup = useMemo(() => {
    const cardTypes: string[] = [];
    for (const m of cardMessages) {
      if (m.cardType) cardTypes.push(m.cardType);
    }
    return isAllTechnicalCards(cardTypes);
  }, [cardMessages]);

  const isLatestGroup = groupId !== null && groupId === latestGroupId;

  // Group-level open/closed (controls section visibility)
  // Technical groups start closed; latest group auto-opens
  const [isGroupOpen, setIsGroupOpen] = useState(() => !isTechnicalGroup);

  // Auto-open when this group becomes the latest
  useEffect(() => {
    if (isLatestGroup) {
      setIsGroupOpen(true);
    }
  }, [isLatestGroup]);

  // Per-card expansion (compact preview vs full card) — store-driven
  const isCardExp = (msgId: string): boolean => {
    if (manuallyExpanded.has(msgId)) return true;
    if (manuallyCollapsed.has(msgId)) return false;
    // Default: expanded if in latest group, collapsed (compact) otherwise
    return isLatestGroup;
  };

  const color = agentColor ?? AGENT_COLORS[agentName.charCodeAt(0) % AGENT_COLORS.length];
  const count = cardMessages.length;

  // Extract summary data
  const summaryData = summaryMessage?.cardData as any;
  const headline = summaryData?.headline;
  const summaryText = summaryData?.summary;

  // Split cards into wireframe vs non-wireframe for multi-page grouping
  const { wireframePages, wireframeMessages, nonWireframeMessages } = useMemo(() => {
    const wfMsgs: Message[] = [];
    const nonWfMsgs: Message[] = [];
    const pages: WireframePage[] = [];

    for (const msg of cardMessages) {
      if (msg.cardType === 'wireframe') {
        wfMsgs.push(msg);
        const cd = msg.cardData as any;
        if (cd) {
          pages.push({
            pageName: cd.pageName || cd.title || `Screen ${wfMsgs.length}`,
            deviceType: cd.deviceType || 'mobile',
            components: normalizeComponents(cd.components),
            layoutDescription: cd.layoutDescription,
            annotations: cd.annotations,
          });
        }
      } else {
        nonWfMsgs.push(msg);
      }
    }

    return { wireframePages: pages, wireframeMessages: wfMsgs, nonWireframeMessages: nonWfMsgs };
  }, [cardMessages]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      style={{ padding: '12px 0' }}
    >
      {/* Group header */}
      <button
        onClick={() => setIsGroupOpen((prev) => !prev)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          width: '100%',
          padding: '8px 0',
          border: 'none',
          background: 'none',
          cursor: 'pointer',
          fontFamily: 'inherit',
        }}
      >
        {/* Agent avatar dot */}
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: '50%',
            backgroundColor: `${color}18`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <div style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: color }} />
        </div>

        {/* Agent name + role */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', flex: 1 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', lineHeight: 1.3 }}>
            {agentName}
          </span>
          <span style={{ fontSize: 11, color: 'var(--stone)', lineHeight: 1.2 }}>
            {agentRole}
          </span>
        </div>

        {/* Technical Details badge (only when collapsed and technical) */}
        {isTechnicalGroup && !isGroupOpen && (
          <span
            style={{
              fontSize: 10,
              color: 'var(--stone)',
              padding: '2px 8px',
              borderRadius: 6,
              backgroundColor: 'var(--whisper)',
              fontWeight: 500,
            }}
          >
            Technical Details
          </span>
        )}

        {/* Deliverable count badge */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            padding: '3px 10px',
            borderRadius: 12,
            backgroundColor: `${color}10`,
            color: color,
            fontSize: 11,
            fontWeight: 600,
          }}
        >
          <Layers size={12} />
          {count} deliverable{count > 1 ? 's' : ''}
        </div>

        {/* Expand/collapse chevron */}
        <motion.div
          animate={{ rotate: isGroupOpen ? 0 : -90 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronDown size={16} color="var(--stone)" />
        </motion.div>
      </button>

      {/* Agent Summary — always visible (never collapses) */}
      {headline && (
        <div
          style={{
            margin: '8px 0 12px',
            padding: '12px 16px',
            borderRadius: 8,
            backgroundColor: 'rgba(97, 114, 243, 0.04)',
            border: '1px solid rgba(97, 114, 243, 0.08)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
            <Sparkles size={14} color="var(--accent)" style={{ marginTop: 2, flexShrink: 0 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', lineHeight: 1.4 }}>
                {headline}
              </span>
              {summaryText && (
                <span style={{ fontSize: 12, color: 'var(--stone)', lineHeight: 1.6 }}>
                  {summaryText}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cards — store-driven expand/collapse per card */}
      <AnimatePresence initial={false}>
        {isGroupOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            style={{ overflow: 'hidden' }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 0 }}>
              {/* Multi-page wireframe group — merge consecutive wireframe cards */}
              {wireframePages.length > 0 && (
                <div data-message-id={wireframeMessages[0]?.id}>
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                    style={{ padding: '8px 0' }}
                  >
                    <ResultCardShell
                      messageId={wireframeMessages[0]?.id ?? ''}
                      sessionId=""
                      agentName={agentName}
                      agentRole={agentRole}
                      agentColor={color}
                      agentId={wireframeMessages[0]?.agentId}
                      cardType="wireframe"
                      editable={false}
                      exportable={true}
                      expandedChildren={<WireframeGroup pages={wireframePages} expanded />}
                    >
                      <WireframeGroup pages={wireframePages} />
                    </ResultCardShell>
                  </motion.div>
                </div>
              )}

              {/* Non-wireframe cards render individually */}
              {nonWireframeMessages.map((msg) => {
                const expanded = isCardExp(msg.id);
                const previewConfig = CARD_PREVIEW_CONFIG[msg.cardType || ''] ?? CARD_PREVIEW_CONFIG['generic_result'];

                return (
                  <div key={msg.id} data-message-id={msg.id}>
                    {expanded ? (
                      // Full card view
                      <>
                        {renderCard(msg) || (
                          <div style={{ padding: '8px 12px', fontSize: 12, color: 'var(--stone)', backgroundColor: 'var(--whisper)', borderRadius: 8 }}>
                            {agentName} &middot; Card data unavailable
                          </div>
                        )}
                        {/* Collapse button for expanded cards (only in non-latest groups or manually expanded) */}
                        {!isLatestGroup && (
                          <button
                            onClick={() => toggleCard(msg.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 4,
                              width: '100%',
                              padding: '4px 0',
                              border: 'none',
                              background: 'none',
                              cursor: 'pointer',
                              fontFamily: 'inherit',
                              fontSize: 11,
                              color: 'var(--stone)',
                            }}
                          >
                            <ChevronDown size={12} style={{ transform: 'rotate(180deg)' }} />
                            Collapse
                          </button>
                        )}
                      </>
                    ) : (
                      // Compact card preview
                      <CompactCardPreview
                        message={msg}
                        config={previewConfig}
                        isExpanded={false}
                        onToggle={() => toggleCard(msg.id)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
