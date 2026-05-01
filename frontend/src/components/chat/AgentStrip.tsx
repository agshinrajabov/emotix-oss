'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle } from 'lucide-react';
import { useChatStore } from '@/lib/store/chatStore';
import type { AgentSummary } from '@/lib/api/sessions';

interface AgentStripProps {
  agents: AgentSummary[];
}

export function AgentStrip({ agents }: AgentStripProps) {
  const { agentStatuses } = useChatStore();

  if (agents.length === 0) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '8px 16px',
        borderBottom: '1px solid var(--whisper)',
        overflowX: 'auto',
        flexShrink: 0,
      }}
    >
      {agents.map((agent) => {
        const agentStatus = agentStatuses[agent.id];
        const status = agentStatus?.status ?? 'idle';
        const currentAction = agentStatus?.currentAction ?? null;
        const isActive = status === 'active';
        const isComplete = status === 'complete';

        return (
          <motion.div
            key={agent.id}
            layout
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 20,
              border: isActive
                ? '1px solid var(--accent)'
                : '1px solid var(--whisper)',
              backgroundColor: isActive
                ? 'rgba(97, 114, 243, 0.12)'
                : 'transparent',
              flexShrink: 0,
              transition: 'all 0.2s ease',
              minWidth: isActive && currentAction ? 160 : 'auto',
              maxWidth: 220,
            }}
          >
            {/* Color dot */}
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: agent.color || 'var(--accent)',
                flexShrink: 0,
              }}
            />

            {/* Agent info */}
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 500,
                  color: isActive ? 'var(--accent)' : 'var(--ink)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {agent.name}
              </div>

              {/* Animated currentAction text */}
              <AnimatePresence mode="wait">
                {isActive && currentAction && (
                  <motion.div
                    key={currentAction}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    style={{
                      fontSize: 10,
                      color: 'var(--accent)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      maxWidth: 150,
                    }}
                  >
                    <motion.span
                      animate={{ opacity: [1, 0.4, 1] }}
                      transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                    >
                      {currentAction}
                    </motion.span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Complete checkmark */}
            {isComplete && (
              <CheckCircle
                size={12}
                style={{ color: 'var(--success)', flexShrink: 0 }}
              />
            )}
          </motion.div>
        );
      })}
    </div>
  );
}
