'use client';

import { useQuery } from '@tanstack/react-query';
import { X, MessageSquare, Package } from 'lucide-react';
import { superadminApi } from '@/lib/api/superadmin';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { LoadingState } from '@/components/shared/LoadingState';
import { formatDistanceToNow, format } from 'date-fns';
import { cn } from '@/lib/utils';

interface SessionDetailPanelProps {
  sessionId: string;
  onClose: () => void;
}

const statusVariant: Record<string, 'success' | 'error' | 'warning' | 'accent' | 'default'> = {
  active: 'accent',
  completed: 'success',
  on_hold: 'warning',
  cancelled: 'error',
};

const roleLabel: Record<string, string> = {
  user: 'User',
  assistant: 'Agent',
  system: 'System',
};

export function SessionDetailPanel({ sessionId, onClose }: SessionDetailPanelProps) {
  const { data: session, isLoading } = useQuery({
    queryKey: ['superadmin-session', sessionId],
    queryFn: () => superadminApi.getSessionDetail(sessionId),
  });

  const deliverableMessages = session?.messages?.filter(
    (m: any) => m.deliverableGroupId,
  ) ?? [];

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 z-40"
        aria-hidden="true"
        onClick={onClose}
      />

      {/* Slide-over panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Session detail"
        className="fixed right-0 top-0 h-full w-[520px] max-w-full bg-paper z-50 shadow-xl flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-whisper shrink-0">
          <span className="text-sm font-semibold text-stone uppercase tracking-wide">
            Session Detail
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-stone hover:text-ink"
            onClick={onClose}
            aria-label="Close panel"
          >
            <X size={18} />
          </Button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden flex flex-col">
          {isLoading || !session ? (
            <div className="p-6">
              <LoadingState message="Loading session..." />
            </div>
          ) : (
            <>
              {/* Session metadata */}
              <div className="px-6 py-4 border-b border-whisper space-y-2 shrink-0">
                <div className="flex items-start gap-3 flex-wrap">
                  <h2 className="text-lg font-bold text-ink leading-tight flex-1 min-w-0 truncate">
                    {session.title || 'Untitled Session'}
                  </h2>
                  <StatusBadge
                    variant={statusVariant[session.status] || 'default'}
                    dot
                    size="md"
                  >
                    {session.status}
                  </StatusBadge>
                </div>
                <div className="flex items-center gap-4 text-xs text-stone flex-wrap">
                  {session.user?.email && (
                    <span className="truncate">{session.user.email}</span>
                  )}
                  <span>
                    {format(new Date(session.createdAt), 'MMM d, yyyy HH:mm')}
                  </span>
                  <span>{session.messages?.length ?? 0} messages</span>
                  {deliverableMessages.length > 0 && (
                    <span>{deliverableMessages.length} deliverables</span>
                  )}
                </div>
              </div>

              {/* Messages */}
              <ScrollArea className="flex-1 px-6 py-4">
                <div className="space-y-3">
                  {session.messages?.length === 0 && (
                    <div className="flex flex-col items-center py-8 text-center">
                      <MessageSquare size={24} className="text-stone mb-2" />
                      <p className="text-sm text-stone">No messages yet</p>
                    </div>
                  )}
                  {session.messages?.map((msg: any) => (
                    <div
                      key={msg.id}
                      className={cn(
                        'rounded-lg border p-3',
                        msg.role === 'user'
                          ? 'border-whisper bg-paper'
                          : 'border-accent-dim bg-accent-dim/20',
                      )}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-medium text-ink">
                          {msg.agentName || roleLabel[msg.role] || msg.role}
                        </span>
                        <div className="flex items-center gap-2">
                          {msg.cardType && (
                            <span className="inline-flex items-center rounded-full bg-whisper px-2 py-0.5 text-xs text-stone">
                              {msg.cardType}
                            </span>
                          )}
                          {msg.deliverableGroupId && (
                            <Package size={12} className="text-success" />
                          )}
                          <span className="text-xs text-stone">
                            {formatDistanceToNow(new Date(msg.createdAt), { addSuffix: true })}
                          </span>
                        </div>
                      </div>
                      <p className="text-sm text-ink leading-relaxed line-clamp-4 whitespace-pre-wrap">
                        {msg.content}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Deliverables section */}
                {deliverableMessages.length > 0 && (
                  <>
                    <Separator className="my-4" />
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-stone/60 mb-3 flex items-center gap-1.5">
                        <Package size={12} />
                        Deliverables
                      </h3>
                      <div className="space-y-2">
                        {deliverableMessages.map((m: any) => (
                          <div
                            key={m.id}
                            className="flex items-center gap-2 rounded-md border border-whisper px-3 py-2"
                          >
                            <span className="inline-flex items-center rounded-full bg-success-bg text-success px-2 py-0.5 text-xs font-medium">
                              {m.cardType || 'deliverable'}
                            </span>
                            <span className="text-sm text-ink truncate flex-1">
                              {m.content?.slice(0, 80) || 'Deliverable'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </ScrollArea>
            </>
          )}
        </div>
      </div>
    </>
  );
}
