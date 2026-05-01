'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Plus, ChevronLeft, ChevronRight, Menu, X, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useChatStore } from '@/lib/store/chatStore';
import { getSessions, createSession, renameSession, deleteSession, type SessionSummary } from '@/lib/api/sessions';
import { formatDistanceToNow } from 'date-fns';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';

const SIDEBAR_STORAGE_KEY = 'chat-sidebar-collapsed';

export function ProjectSidebar() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { sessions, setSessions, currentSessionId, setCurrentSession, addSession, updateSession } = useChatStore();

  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  });
  const [isCreating, setIsCreating] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // T007: Hover state for kebab menu visibility (desktop only)
  const [hoveredSessionId, setHoveredSessionId] = useState<string | null>(null);
  const [menuOpenSessionId, setMenuOpenSessionId] = useState<string | null>(null);

  // T008: Inline rename state
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const renameInputRef = useRef<HTMLInputElement>(null);

  // T009: Delete confirmation dialog state
  const [deleteTargetSession, setDeleteTargetSession] = useState<SessionSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Detect mobile viewport
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    setIsMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const { isLoading, data: sessionData } = useQuery({
    queryKey: ['sessions'],
    queryFn: getSessions,
  });

  useEffect(() => {
    if (sessionData) setSessions(sessionData);
  }, [sessionData, setSessions]);

  // Sync collapsed state to localStorage
  useEffect(() => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
  }, [collapsed]);

  // T008: Auto-focus and select text when entering rename mode
  useEffect(() => {
    if (editingSessionId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [editingSessionId]);

  const handleSessionClick = (session: SessionSummary) => {
    if (editingSessionId === session.id) return; // Don't navigate while editing
    setCurrentSession(session.id);
    router.push(`/chat/${session.id}`);
    if (isMobile) setMobileOpen(false);
  };

  const handleNewSession = async () => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const newSession = await createSession({
        name: `Session ${new Date().toLocaleDateString()}`,
      });
      const summary: SessionSummary = {
        id: newSession.id,
        name: newSession.name,
        lastMessage: null,
        messageCount: 0,
        agentCount: newSession.agents?.length ?? 0,
        updatedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };
      addSession(summary);
      setCurrentSession(newSession.id);
      router.push(`/chat/${newSession.id}`);
    } finally {
      setIsCreating(false);
    }
  };

  // T008: Handle rename submit
  const handleRename = useCallback(async (sessionId: string, newName: string) => {
    const trimmed = newName.trim();
    const currentSession = sessions.find((s) => s.id === sessionId);
    if (!trimmed || trimmed === currentSession?.name) {
      setEditingSessionId(null);
      return;
    }
    try {
      const result = await renameSession(sessionId, trimmed);
      updateSession(sessionId, { name: result.name, updatedAt: new Date().toISOString() });
    } catch (err) {
      console.error('Failed to rename session:', err);
    }
    setEditingSessionId(null);
  }, [sessions, updateSession]);

  // T010: Handle delete — optimistic removal then API call
  const handleDelete = useCallback(async () => {
    if (!deleteTargetSession || isDeleting) return;
    setIsDeleting(true);
    const targetId = deleteTargetSession.id;
    const wasActive = targetId === currentSessionId;

    // Optimistic: remove from UI immediately
    setSessions(sessions.filter((s) => s.id !== targetId));
    setDeleteTargetSession(null);

    if (wasActive) {
      setCurrentSession(null);
      router.push('/chat');
    }

    try {
      await deleteSession(targetId);
    } catch (err) {
      console.error('Failed to delete session:', err);
    } finally {
      setIsDeleting(false);
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
    }
  }, [deleteTargetSession, isDeleting, sessions, currentSessionId, setSessions, setCurrentSession, router, queryClient]);

  const sidebarWidth = collapsed ? 48 : 260;

  // Shared session list content
  const sessionListContent = (compact: boolean) => (
    <>
      {isLoading ? (
        Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            style={{
              height: compact ? 40 : 60,
              borderRadius: 8,
              backgroundColor: 'var(--whisper)',
              marginBottom: 4,
              opacity: 0.6,
              animation: 'pulse 1.5s ease-in-out infinite',
            }}
          />
        ))
      ) : sessions.length === 0 ? (
        !compact && (
          <p style={{ fontSize: 12, color: 'var(--stone)', padding: '8px 4px', textAlign: 'center' }}>
            No sessions yet
          </p>
        )
      ) : (
        sessions.map((session) => {
          const isActive = session.id === currentSessionId;
          const isHovered = hoveredSessionId === session.id;
          const isEditing = editingSessionId === session.id;
          const isMenuOpen = menuOpenSessionId === session.id;
          const showKebab = !compact && (isHovered || isMobile || isActive || isMenuOpen);

          return (
            <div
              key={session.id}
              style={{ position: 'relative' }}
              onMouseEnter={() => setHoveredSessionId(session.id)}
              onMouseLeave={() => setHoveredSessionId(null)}
            >
              <button
                onClick={() => handleSessionClick(session)}
                title={isEditing ? undefined : session.name}
                style={{
                  width: '100%',
                  padding: compact ? '8px' : '10px 12px',
                  paddingRight: compact ? '8px' : showKebab ? '36px' : '12px',
                  borderRadius: 8,
                  border: 'none',
                  backgroundColor: isActive ? 'rgba(97, 114, 243, 0.12)' : 'transparent',
                  cursor: isEditing ? 'default' : 'pointer',
                  display: 'flex',
                  alignItems: compact ? 'center' : 'flex-start',
                  justifyContent: compact ? 'center' : 'flex-start',
                  gap: 8,
                  marginBottom: 2,
                  textAlign: 'left',
                  transition: 'background-color 0.15s',
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--whisper)';
                  }
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.backgroundColor = isActive
                    ? 'rgba(97, 114, 243, 0.12)'
                    : 'transparent';
                }}
              >
                <MessageSquare
                  size={16}
                  style={{ color: isActive ? 'var(--accent)' : 'var(--stone)', flexShrink: 0, marginTop: compact ? 0 : 2 }}
                />
                {!compact && (
                  <div style={{ minWidth: 0, flex: 1 }}>
                    {isEditing ? (
                      <input
                        ref={renameInputRef}
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleRename(session.id, editingName);
                          }
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            setEditingSessionId(null);
                          }
                        }}
                        onBlur={() => handleRename(session.id, editingName)}
                        onClick={(e) => e.stopPropagation()}
                        maxLength={100}
                        style={{
                          width: '100%',
                          fontSize: 13,
                          fontWeight: 500,
                          color: 'var(--ink)',
                          backgroundColor: 'var(--paper)',
                          border: '1px solid var(--accent)',
                          borderRadius: 4,
                          padding: '2px 6px',
                          outline: 'none',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: isActive ? 600 : 400,
                          color: 'var(--ink)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {session.name}
                      </div>
                    )}
                    {!isEditing && session.lastMessage && (
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--stone)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          marginTop: 2,
                        }}
                      >
                        {session.lastMessage}
                      </div>
                    )}
                    {!isEditing && (
                      <div style={{ fontSize: 11, color: 'var(--stone)', marginTop: 2, opacity: 0.7 }}>
                        {formatDistanceToNow(new Date(session.updatedAt), { addSuffix: true })}
                      </div>
                    )}
                  </div>
                )}
              </button>

              {/* T007: Kebab menu (3-dot) */}
              {showKebab && !isEditing && (
                <div
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                  }}
                >
                  <DropdownMenu onOpenChange={(open) => setMenuOpenSessionId(open ? session.id : null)}>
                    <DropdownMenuTrigger asChild>
                      <button
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 4,
                          border: 'none',
                          backgroundColor: 'transparent',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--stone)',
                          transition: 'background-color 0.15s',
                        }}
                        onMouseEnter={(e) => {
                          (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'rgba(0,0,0,0.06)';
                        }}
                        onMouseLeave={(e) => {
                          (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent';
                        }}
                      >
                        <MoreHorizontal size={14} />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      side="bottom"
                      style={{
                        minWidth: '140px',
                        padding: '4px',
                        borderRadius: '8px',
                        border: '1px solid var(--whisper)',
                        backgroundColor: 'var(--paper)',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                      }}
                    >
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingSessionId(session.id);
                          setEditingName(session.name);
                        }}
                        style={{
                          fontSize: 13,
                          padding: '8px 10px',
                          borderRadius: 6,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          color: 'var(--ink)',
                        }}
                      >
                        <Pencil size={14} />
                        Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTargetSession(session);
                        }}
                        style={{
                          fontSize: 13,
                          padding: '8px 10px',
                          borderRadius: 6,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          color: 'var(--error)',
                        }}
                      >
                        <Trash2 size={14} />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}
            </div>
          );
        })
      )}
    </>
  );

  // ---- Mobile: hamburger + bottom-sheet drawer ----
  if (isMobile) {
    return (
      <>
        {/* Hamburger toggle — positioned fixed so page can render full-width */}
        <button
          onClick={() => setMobileOpen(true)}
          style={{
            position: 'fixed',
            top: 12,
            left: 12,
            zIndex: 60,
            width: 36,
            height: 36,
            borderRadius: 10,
            border: '1px solid var(--whisper)',
            backgroundColor: 'var(--paper)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--ink)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
          }}
        >
          <Menu size={18} />
        </button>

        <AnimatePresence>
          {mobileOpen && (
            <>
              {/* Backdrop */}
              <motion.div
                key="backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => setMobileOpen(false)}
                style={{
                  position: 'fixed',
                  inset: 0,
                  backgroundColor: 'rgba(0,0,0,0.3)',
                  zIndex: 70,
                }}
              />

              {/* Bottom-sheet drawer */}
              <motion.div
                key="drawer"
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  position: 'fixed',
                  bottom: 0,
                  left: 0,
                  right: 0,
                  maxHeight: '70vh',
                  backgroundColor: 'var(--paper)',
                  borderTopLeftRadius: 16,
                  borderTopRightRadius: 16,
                  zIndex: 80,
                  display: 'flex',
                  flexDirection: 'column',
                  boxShadow: '0 -4px 24px rgba(0,0,0,0.12)',
                }}
              >
                {/* Drag handle */}
                <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 4px' }}>
                  <div style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: 'var(--whisper)' }} />
                </div>

                {/* Header */}
                <div
                  style={{
                    padding: '8px 16px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)' }}>Sessions</span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      onClick={handleNewSession}
                      disabled={isCreating}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 8,
                        border: '1px solid var(--whisper)',
                        backgroundColor: 'transparent',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--stone)',
                      }}
                    >
                      <Plus size={16} />
                    </button>
                    <button
                      onClick={() => setMobileOpen(false)}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 8,
                        border: 'none',
                        backgroundColor: 'transparent',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--stone)',
                      }}
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>

                {/* Session list */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '0 12px 16px' }}>
                  {sessionListContent(false)}
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* T009: Delete confirmation dialog (mobile) */}
        <Dialog open={!!deleteTargetSession} onOpenChange={() => setDeleteTargetSession(null)}>
          <DialogContent style={{ maxWidth: 400, borderRadius: 12, padding: '24px' }}>
            <DialogHeader>
              <DialogTitle style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>
                Delete Session
              </DialogTitle>
              <DialogDescription style={{ fontSize: 13, color: 'var(--stone)', marginTop: 8 }}>
                Are you sure you want to delete &ldquo;{deleteTargetSession?.name}&rdquo;? All messages, results, and data will be permanently removed. This action cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
              <button
                onClick={() => setDeleteTargetSession(null)}
                style={{
                  padding: '8px 16px',
                  fontSize: 13,
                  fontWeight: 500,
                  borderRadius: 6,
                  border: '1px solid var(--whisper)',
                  backgroundColor: 'var(--paper)',
                  color: 'var(--ink)',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={isDeleting}
                style={{
                  padding: '8px 16px',
                  fontSize: 13,
                  fontWeight: 500,
                  borderRadius: 6,
                  border: 'none',
                  backgroundColor: 'var(--error)',
                  color: '#ffffff',
                  cursor: isDeleting ? 'not-allowed' : 'pointer',
                  opacity: isDeleting ? 0.7 : 1,
                }}
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  // ---- Desktop: collapsible sidebar ----
  return (
    <>
      <motion.aside
        animate={{ width: sidebarWidth }}
        transition={{ duration: 0.2, ease: 'easeInOut' }}
        style={{
          height: '100%',
          borderRight: '1px solid var(--whisper)',
          backgroundColor: 'var(--paper)',
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0,
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: collapsed ? '12px 8px' : '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'space-between',
            borderBottom: '1px solid var(--whisper)',
            height: 56,
          }}
        >
          {!collapsed && (
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>Sessions</span>
          )}

          <button
            onClick={handleNewSession}
            disabled={isCreating}
            title="New session"
            style={{
              width: 28,
              height: 28,
              borderRadius: 6,
              border: '1px solid var(--whisper)',
              backgroundColor: 'transparent',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--stone)',
              flexShrink: 0,
            }}
          >
            <Plus size={14} />
          </button>
        </div>

        {/* Session list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: collapsed ? '8px 4px' : '8px' }}>
          {sessionListContent(collapsed)}
        </div>

        {/* Collapse toggle */}
        <div
          style={{
            padding: '8px',
            borderTop: '1px solid var(--whisper)',
            display: 'flex',
            justifyContent: collapsed ? 'center' : 'flex-end',
          }}
        >
          <button
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            style={{
              width: 28,
              height: 28,
              borderRadius: 6,
              border: '1px solid var(--whisper)',
              backgroundColor: 'transparent',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--stone)',
            }}
          >
            {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>
        </div>
      </motion.aside>

      {/* T009: Delete confirmation dialog (desktop) */}
      <Dialog open={!!deleteTargetSession} onOpenChange={() => setDeleteTargetSession(null)}>
        <DialogContent style={{ maxWidth: 400, borderRadius: 12, padding: '24px' }}>
          <DialogHeader>
            <DialogTitle style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>
              Delete Session
            </DialogTitle>
            <DialogDescription style={{ fontSize: 13, color: 'var(--stone)', marginTop: 8 }}>
              Are you sure you want to delete &ldquo;{deleteTargetSession?.name}&rdquo;? All messages, results, and data will be permanently removed. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
            <button
              onClick={() => setDeleteTargetSession(null)}
              style={{
                padding: '8px 16px',
                fontSize: 13,
                fontWeight: 500,
                borderRadius: 6,
                border: '1px solid var(--whisper)',
                backgroundColor: 'var(--paper)',
                color: 'var(--ink)',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              onClick={handleDelete}
              disabled={isDeleting}
              style={{
                padding: '8px 16px',
                fontSize: 13,
                fontWeight: 500,
                borderRadius: 6,
                border: 'none',
                backgroundColor: 'var(--error)',
                color: '#ffffff',
                cursor: isDeleting ? 'not-allowed' : 'pointer',
                opacity: isDeleting ? 0.7 : 1,
              }}
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
