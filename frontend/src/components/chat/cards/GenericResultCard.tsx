'use client';

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ResultCardShell } from './ResultCardShell';

interface GenericResultCardProps {
  messageId: string;
  sessionId: string;
  content: string;
  agentName: string;
  agentRole: string;
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

function GenericResultCardInner({
  messageId,
  sessionId,
  content,
  agentName,
  agentRole,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: GenericResultCardProps) {
  const isStreaming = status === 'streaming';

  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={agentName}
      agentRole={agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="generic_result"
      status={status}
      editable={false}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      <div style={{ fontSize: 13, lineHeight: 1.7, color: 'var(--ink)' }}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            p: ({ children }) => <p style={{ marginBottom: 8, marginTop: 0 }}>{children}</p>,
            ul: ({ children }) => <ul style={{ paddingLeft: 16, marginBottom: 8 }}>{children}</ul>,
            ol: ({ children }) => <ol style={{ paddingLeft: 16, marginBottom: 8 }}>{children}</ol>,
            li: ({ children }) => <li style={{ marginBottom: 3 }}>{children}</li>,
            strong: ({ children }) => <strong style={{ fontWeight: 600, color: 'var(--ink)' }}>{children}</strong>,
            h3: ({ children }) => (
              <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', margin: '12px 0 6px' }}>
                {children}
              </h3>
            ),
            code: ({ children }) => (
              <code
                style={{
                  backgroundColor: 'var(--whisper)',
                  borderRadius: 4,
                  padding: '1px 5px',
                  fontSize: 12,
                  fontFamily: 'monospace',
                }}
              >
                {children}
              </code>
            ),
          }}
        >
          {content}
        </ReactMarkdown>

        {isStreaming && (
          <span
            style={{
              display: 'inline-block',
              width: 2,
              height: 14,
              backgroundColor: 'var(--accent)',
              marginLeft: 2,
              animation: 'blink 1s step-end infinite',
              verticalAlign: 'middle',
            }}
          />
        )}
      </div>

      <style>{`
        @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
      `}</style>
    </ResultCardShell>
  );
}

export const GenericResultCard = React.memo(GenericResultCardInner);
