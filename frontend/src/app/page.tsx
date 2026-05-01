'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowUp,
  MessageSquare,
  Clock,
  Sparkles,
} from 'lucide-react';
import { PageLoader, InlineSpinner } from '@/components/loading';
import { useAuthStore } from '@/lib/store/authStore';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { MinimalHeader } from '@/components/layout/MinimalHeader';
import { workspaceApi } from '@/lib/api/workspaces';
import { getSessions, createSession, sendMessage, type SessionSummary } from '@/lib/api/sessions';
import { useResponsive } from '@/hooks/useResponsive';

// ── Helpers ──────────────────────────────────────────────────────────

function relativeTime(dateStr: string | undefined): string {
  if (!dateStr) return '';
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diffMs = now - then;
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays === 1) return 'yesterday';
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

const STARTER_PROMPTS = [
  'B2B invoice tool for freelancers',
  'AI-powered fitness coaching app',
  'Marketplace for local food producers',
];

// ── Main Component ───────────────────────────────────────────────────

export default function HomePage() {
  const router = useRouter();
  const { isAuthenticated, _hasHydrated, token } = useAuthStore();
  const { currentWorkspace, setCurrentWorkspace, setWorkspaces } = useWorkspaceStore();

  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [idea, setIdea] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { isMobile } = useResponsive();

  // Auth redirect
  useEffect(() => {
    if (_hasHydrated && !isAuthenticated) {
      router.replace('/login');
    }
  }, [_hasHydrated, isAuthenticated, router]);

  // Fetch workspace + sessions
  useEffect(() => {
    const fetchData = async () => {
      if (!isAuthenticated || !token) return;

      try {
        setIsLoading(true);

        // Ensure workspace exists
        if (!currentWorkspace) {
          const workspaces = await workspaceApi.getAll();
          if (workspaces.length > 0) {
            setWorkspaces(workspaces);
            setCurrentWorkspace(workspaces[0]);
          }
        }

        // Fetch chat sessions
        const sessionData = await getSessions();
        setSessions(sessionData);
      } catch (err) {
        console.error('Failed to fetch data:', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [isAuthenticated, token, currentWorkspace, setWorkspaces, setCurrentWorkspace]);

  const handleSubmit = useCallback(async () => {
    const trimmed = idea.trim();
    if (!trimmed || isCreating) return;

    setIsCreating(true);
    try {
      const session = await createSession({
        name: trimmed.slice(0, 60),
        idea: trimmed,
      });

      // Send the idea as the first message
      await sendMessage(session.id, { content: trimmed });

      router.push(`/chat/${session.id}`);
    } catch (err) {
      console.error('Failed to create session:', err);
      setIsCreating(false);
    }
  }, [idea, isCreating, router]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  if (!_hasHydrated || isLoading) {
    return <PageLoader />;
  }

  if (!isAuthenticated) return null;

  const recentSessions = sessions.slice(0, 5);
  const hasSessions = recentSessions.length > 0;
  const hasText = idea.trim().length > 0;

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--paper)' }}>
      <MinimalHeader />

      <main style={{
        maxWidth: 680,
        margin: '0 auto',
        padding: isMobile ? '40px 16px' : '80px 20px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
      }}>
        {/* Hero: centered input like Claude */}
        <div style={{
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          marginBottom: hasSessions ? 48 : 0,
        }}>
          {/* Icon */}
          <div style={{
            width: 56,
            height: 56,
            borderRadius: 16,
            background: 'linear-gradient(135deg, rgba(97,114,243,0.12) 0%, rgba(97,114,243,0.06) 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 20,
          }}>
            <Sparkles style={{ width: 24, height: 24, color: 'var(--accent)' }} />
          </div>

          <h1 style={{
            fontSize: isMobile ? 24 : 30,
            fontWeight: 600,
            color: 'var(--ink)',
            marginBottom: 8,
            letterSpacing: '-0.02em',
            textAlign: 'center',
          }}>
            What are you building?
          </h1>
          <p style={{
            fontSize: isMobile ? 14 : 15,
            color: 'var(--stone)',
            lineHeight: 1.6,
            textAlign: 'center',
            maxWidth: 440,
            marginBottom: 28,
          }}>
            Describe your startup idea. Your AI agents will research competitors, analyze the market, and deliver strategic insights.
          </p>

          {/* Input box — Claude-style centered */}
          <div style={{
            width: '100%',
            border: '1px solid var(--whisper)',
            borderRadius: 20,
            backgroundColor: 'var(--paper)',
            boxShadow: '0 4px 20px rgba(0,0,0,0.06)',
            overflow: 'hidden',
            transition: 'border-color 0.2s, box-shadow 0.2s',
          }}>
            <div style={{ padding: '16px 20px 8px' }}>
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
                rows={2}
                style={{
                  width: '100%',
                  border: 'none',
                  outline: 'none',
                  resize: 'none',
                  backgroundColor: 'transparent',
                  fontSize: 15,
                  color: 'var(--ink)',
                  lineHeight: 1.6,
                  minHeight: 48,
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
              padding: '6px 12px 12px',
            }}>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!hasText || isCreating}
                style={{
                  width: 36,
                  height: 36,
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
                  <ArrowUp size={16} />
                )}
              </button>
            </div>
          </div>

          {/* Starter prompt chips */}
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            justifyContent: 'center',
            marginTop: 16,
          }}>
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                onClick={() => setIdea(prompt)}
                style={{
                  padding: '7px 14px',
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
        </div>

        {/* Recent sessions */}
        {hasSessions && (
          <div style={{ width: '100%' }}>
            <h2 style={{
              fontSize: 12,
              fontWeight: 600,
              color: 'var(--stone)',
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              marginBottom: 12,
            }}>
              Recent sessions
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {recentSessions.map((session) => (
                <button
                  key={session.id}
                  onClick={() => router.push(`/chat/${session.id}`)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 14px',
                    backgroundColor: 'var(--paper)',
                    border: '1px solid var(--whisper)',
                    borderRadius: 10,
                    cursor: 'pointer',
                    textAlign: 'left',
                    width: '100%',
                    transition: 'border-color 0.15s, box-shadow 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = 'var(--accent)';
                    e.currentTarget.style.boxShadow = '0 2px 8px rgba(97, 114, 243, 0.08)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--whisper)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  {/* Icon */}
                  <div style={{
                    width: 32,
                    height: 32,
                    borderRadius: 8,
                    backgroundColor: 'rgba(97, 114, 243, 0.08)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <MessageSquare style={{ width: 16, height: 16, color: 'var(--accent)' }} />
                  </div>

                  {/* Content */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      fontSize: 14,
                      fontWeight: 500,
                      color: 'var(--ink)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}>
                      {session.name}
                    </div>
                    {session.lastMessage && (
                      <div style={{
                        fontSize: 13,
                        color: 'var(--stone)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        marginTop: 1,
                      }}>
                        {session.lastMessage}
                      </div>
                    )}
                  </div>

                  {/* Time */}
                  <span style={{
                    fontSize: 12,
                    color: 'var(--stone)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    flexShrink: 0,
                  }}>
                    <Clock style={{ width: 12, height: 12 }} />
                    {relativeTime(session.updatedAt)}
                  </span>
                </button>
              ))}
            </div>

            {sessions.length > 5 && (
              <button
                onClick={() => router.push('/chat')}
                style={{
                  display: 'block',
                  margin: '12px auto 0',
                  padding: '8px 16px',
                  fontSize: 13,
                  fontWeight: 500,
                  color: 'var(--accent)',
                  backgroundColor: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                View all sessions
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
