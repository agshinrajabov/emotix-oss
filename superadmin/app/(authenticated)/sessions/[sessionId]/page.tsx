'use client';

import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, MessageSquare, Package, User, Layers } from 'lucide-react';
import { format } from 'date-fns';
import { superadminApi } from '@/lib/api/superadmin';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { LoadingState } from '@/components/shared/LoadingState';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { DeliverableCard, type SessionMessage } from '@/components/sessions/DeliverableCard';
import { cn } from '@/lib/utils';

// ── Types ────────────────────────────────────────────────────────────────────

interface SessionDetail {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  user: { id: string; email: string; name?: string } | null;
  messages: SessionMessage[];
}

// ── Status mapping ────────────────────────────────────────────────────────────

const statusVariant: Record<string, 'success' | 'error' | 'warning' | 'accent' | 'default'> = {
  active: 'accent',
  completed: 'success',
  on_hold: 'warning',
  cancelled: 'error',
};

// ── Thread item types ─────────────────────────────────────────────────────────

type ThreadItem =
  | { kind: 'user'; message: SessionMessage }
  | { kind: 'agent-text'; message: SessionMessage }
  | { kind: 'system'; message: SessionMessage }
  | { kind: 'deliverable-group'; groupId: string; messages: SessionMessage[] };

// ── Build thread from flat messages ──────────────────────────────────────────

function buildThread(messages: SessionMessage[]): ThreadItem[] {
  const items: ThreadItem[] = [];
  let i = 0;

  while (i < messages.length) {
    const msg = messages[i];

    // Deliverable group: collect consecutive messages with the same groupId
    if (msg.deliverableGroupId) {
      const groupId = msg.deliverableGroupId;
      const group: SessionMessage[] = [];
      while (i < messages.length && messages[i].deliverableGroupId === groupId) {
        group.push(messages[i]);
        i++;
      }
      items.push({ kind: 'deliverable-group', groupId, messages: group });
      continue;
    }

    if (msg.role === 'user') {
      items.push({ kind: 'user', message: msg });
    } else if (msg.role === 'system') {
      items.push({ kind: 'system', message: msg });
    } else {
      // agent with no deliverableGroupId (plain text or agent_summary)
      items.push({ kind: 'agent-text', message: msg });
    }

    i++;
  }

  return items;
}

// ── Message bubble components ─────────────────────────────────────────────────

function UserBubble({ message }: { message: SessionMessage }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[75%] rounded-2xl rounded-tr-sm bg-whisper/60 border border-whisper px-4 py-3">
        <pre className="whitespace-pre-wrap text-sm text-ink font-sans leading-relaxed">
          {message.content}
        </pre>
        <p className="mt-1.5 text-right text-[10px] text-stone/50">
          {format(new Date(message.createdAt), 'HH:mm')}
        </p>
      </div>
    </div>
  );
}

function AgentTextBubble({ message }: { message: SessionMessage }) {
  return (
    <div className="flex flex-col gap-1.5">
      {message.agentName && (
        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-accent-primary">
          <span className="h-1.5 w-1.5 rounded-full bg-accent-primary" />
          {message.agentName}
        </span>
      )}
      <div className="max-w-[80%] rounded-2xl rounded-tl-sm border border-accent-border bg-accent-dim/20 px-4 py-3">
        <pre className="whitespace-pre-wrap text-sm text-ink font-sans leading-relaxed">
          {message.content}
        </pre>
        <p className="mt-1.5 text-[10px] text-stone/50">
          {format(new Date(message.createdAt), 'HH:mm')}
        </p>
      </div>
    </div>
  );
}

function SystemMessage({ message }: { message: SessionMessage }) {
  if (!message.content?.trim()) return null;
  return (
    <div className="flex justify-center">
      <span className="rounded-full bg-whisper/80 px-3 py-1 text-[11px] text-stone">
        {message.content}
      </span>
    </div>
  );
}

// ── Meta stat pill ────────────────────────────────────────────────────────────

function MetaPill({
  icon: Icon,
  children,
}: {
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-stone">
      <Icon size={13} className="shrink-0 text-stone/60" />
      {children}
    </span>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function SessionDetailPage({
  params,
}: {
  params: { sessionId: string };
}) {
  const router = useRouter();
  const { sessionId } = params;

  const { data: session, isLoading, isError } = useQuery<SessionDetail>({
    queryKey: ['superadmin-session', sessionId],
    queryFn: () => superadminApi.getSessionDetail(sessionId),
    retry: 1,
  });

  const thread = session ? buildThread(session.messages ?? []) : [];

  const deliverableCount =
    session?.messages?.filter((m) => m.deliverableGroupId).length ?? 0;

  // ── Render ──────────────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <LoadingState message="Loading session..." />
      </div>
    );
  }

  if (isError || !session) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
        <MessageSquare size={32} className="text-stone/40" />
        <p className="text-sm text-stone">Session not found or failed to load.</p>
        <Button variant="outline" size="sm" onClick={() => router.back()}>
          <ArrowLeft size={14} className="mr-1.5" />
          Back
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-0">
      {/* Back button */}
      <button
        type="button"
        onClick={() => router.back()}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-stone hover:text-ink transition-colors"
      >
        <ArrowLeft size={15} />
        Back to Contexts
      </button>

      {/* Page header with status badge */}
      <PageHeader
        title={session.title || 'Untitled Context'}
        actions={
          <StatusBadge
            variant={statusVariant[session.status] ?? 'default'}
            dot
            size="md"
          >
            {session.status.replace('_', ' ')}
          </StatusBadge>
        }
      />

      {/* Metadata row */}
      <div className="mb-6 flex flex-wrap items-center gap-4 rounded-xl border border-whisper bg-paper px-4 py-3">
        {session.user?.email && (
          <MetaPill icon={User}>{session.user.email}</MetaPill>
        )}
        <MetaPill icon={Layers}>
          Created {format(new Date(session.createdAt), 'MMM d, yyyy HH:mm')}
        </MetaPill>
        <MetaPill icon={MessageSquare}>
          {session.messages?.length ?? 0}{' '}
          {(session.messages?.length ?? 0) === 1 ? 'message' : 'messages'}
        </MetaPill>
        {deliverableCount > 0 && (
          <MetaPill icon={Package}>
            {deliverableCount}{' '}
            {deliverableCount === 1 ? 'deliverable' : 'deliverables'}
          </MetaPill>
        )}
      </div>

      {/* Chat thread */}
      {thread.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <MessageSquare size={28} className="text-stone/30" />
          <p className="text-sm text-stone">No messages in this session.</p>
        </div>
      ) : (
        <ScrollArea className="flex-1">
          <div className="space-y-4 pb-8">
            {thread.map((item) => {
              switch (item.kind) {
                case 'user':
                  return <UserBubble key={item.message.id} message={item.message} />;
                case 'agent-text':
                  return <AgentTextBubble key={item.message.id} message={item.message} />;
                case 'system':
                  return <SystemMessage key={item.message.id} message={item.message} />;
                case 'deliverable-group':
                  return (
                    <DeliverableCard
                      key={item.groupId}
                      groupId={item.groupId}
                      messages={item.messages}
                    />
                  );
              }
            })}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}
