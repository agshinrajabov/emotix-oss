'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSessions, createSession, sendMessage } from '@/lib/api/sessions';
import { useChatStore } from '@/lib/store/chatStore';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { workspaceApi } from '@/lib/api/workspaces';
import { wsClient } from '@/lib/websocket';
import { attachEarlySocketListeners } from '@/lib/hooks/useChatSocket';
import { LoadingScreen, GridAnimation, InlineSpinner } from '@/components/loading';
import { ArrowUp } from 'lucide-react';

/**
 * Default chat route — redirects to most recent session or shows empty state.
 */
export default function ChatPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { setSessions, setIsLoading, setCurrentSession } = useChatStore();
  const [idea, setIdea] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { data: sessions, isLoading } = useQuery({
    queryKey: ['sessions'],
    queryFn: getSessions,
  });

  // If sessions exist, redirect to the most recent one
  useEffect(() => {
    if (isLoading || !sessions) return;

    if (sessions.length > 0) {
      setSessions(sessions);
      router.replace(`/chat/${sessions[0].id}`);
    }
  }, [sessions, isLoading, router, setSessions]);

  const handleSubmit = useCallback(async () => {
    const trimmed = idea.trim();
    if (!trimmed || isCreating) return;

    setIsCreating(true);
    try {
      const session = await createSession({
        name: trimmed.slice(0, 60),
        idea: trimmed,
      });

      // 🔑 CRITICAL: Join the WebSocket workspace room BEFORE sending the message.
      // The backend emits all agent events to workspace:{id} rooms.
      // Without joining the room first, the frontend misses all events.
      const workspaceId = session.workspaceId;

      if (workspaceId) {
        // Direct join using the workspaceId from session creation response
        wsClient.joinWorkspace(workspaceId);
      }

      // Also refresh workspace data so layout.tsx picks it up for future navigation
      const freshWorkspaces = await queryClient.fetchQuery({
        queryKey: ['workspaces'],
        queryFn: workspaceApi.getAll,
        staleTime: 0,
      });

      if (freshWorkspaces && freshWorkspaces.length > 0) {
        const { setWorkspaces, setCurrentWorkspace } = useWorkspaceStore.getState();
        setWorkspaces(freshWorkspaces);
        setCurrentWorkspace(freshWorkspaces[0]);

        // If workspaceId wasn't in response, join using fetched workspace
        if (!workspaceId) {
          wsClient.joinWorkspace(freshWorkspaces[0].id);
        }
      }

      // 🔑 CRITICAL: Set current session and attach socket listeners BEFORE sending
      // the message. The backend emits agent_queue/agent_status events immediately
      // after sendMessage, and without listeners they're lost during navigation.
      setCurrentSession(session.id);
      setIsLoading(true);
      const detachListeners = attachEarlySocketListeners(session.id);

      // Now safe to send the message — we're in the workspace room and listeners are ready
      await sendMessage(session.id, { content: trimmed });

      router.replace(`/chat/${session.id}`);

      // Clean up early listeners after a delay — useChatSocket in the session page
      // will take over. The store already has the captured events.
      setTimeout(() => detachListeners(), 5000);
    } catch (err) {
      console.error('Failed to create session:', err);
      setIsCreating(false);
    }
  }, [idea, isCreating, router, queryClient]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  // Show loading while fetching sessions
  if (isLoading) {
    return <LoadingScreen animation={<GridAnimation />} text="Opening your workspace..." />;
  }

  // If sessions exist, show loading (redirect is happening)
  if (sessions && sessions.length > 0) {
    return <LoadingScreen animation={<GridAnimation />} text="Opening your workspace..." />;
  }

  // Empty state — no sessions yet
  const hasText = idea.trim().length > 0;

  return (
    <div style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '40px 24px',
      backgroundColor: 'var(--paper)',
    }}>
      {/* Icon */}
      <div style={{
        width: 72,
        height: 72,
        borderRadius: 20,
        background: 'linear-gradient(135deg, rgba(97,114,243,0.12) 0%, rgba(97,114,243,0.06) 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 28,
      }}>
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"
            stroke="var(--accent)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {/* Heading */}
      <h1 style={{
        fontSize: 32,
        fontWeight: 600,
        color: 'var(--ink)',
        marginBottom: 12,
        letterSpacing: '-0.02em',
        textAlign: 'center',
      }}>
        What are you building?
      </h1>
      <p style={{
        fontSize: 16,
        color: 'var(--stone)',
        textAlign: 'center',
        maxWidth: 480,
        lineHeight: 1.6,
        marginBottom: 40,
      }}>
        Describe your startup idea. Your AI agents will research competitors, analyze the market, and provide strategic insights.
      </p>

      {/* Input */}
      <div style={{
        width: '100%',
        maxWidth: 640,
        border: '1px solid var(--whisper)',
        borderRadius: 20,
        backgroundColor: 'var(--paper)',
        boxShadow: '0 4px 20px rgba(0,0,0,0.06)',
        overflow: 'hidden',
      }}>
        <div style={{ padding: '18px 22px 10px' }}>
          <textarea
            ref={textareaRef}
            value={idea}
            onChange={(e) => {
              setIdea(e.target.value);
              const ta = e.target;
              ta.style.height = 'auto';
              ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;
            }}
            onKeyDown={handleKeyDown}
            disabled={isCreating}
            placeholder="Describe your startup idea..."
            rows={3}
            style={{
              width: '100%',
              border: 'none',
              outline: 'none',
              resize: 'none',
              backgroundColor: 'transparent',
              fontSize: 16,
              color: 'var(--ink)',
              lineHeight: 1.6,
              minHeight: 72,
              maxHeight: 200,
              overflow: 'auto',
              fontFamily: 'inherit',
            }}
          />
        </div>

        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          padding: '8px 14px 14px',
        }}>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!hasText || isCreating}
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              border: 'none',
              backgroundColor: hasText && !isCreating ? 'var(--accent)' : 'var(--whisper)',
              color: hasText && !isCreating ? '#ffffff' : 'var(--stone)',
              cursor: hasText && !isCreating ? 'pointer' : 'default',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              transition: 'background-color 0.15s, color 0.15s',
            }}
          >
            {isCreating ? (
              <InlineSpinner size="md" />
            ) : (
              <ArrowUp size={18} />
            )}
          </button>
        </div>
      </div>

      <p style={{
        fontSize: 12,
        color: 'var(--stone)',
        textAlign: 'center',
        marginTop: 16,
        opacity: 0.6,
      }}>
        Research is backed by real-time data. Always validate key decisions with your own expertise.
      </p>
    </div>
  );
}
