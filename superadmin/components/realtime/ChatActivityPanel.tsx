'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { MessageSquare } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import type { ChatActivityEvent } from '@/lib/services/websocket';

const typeConfig: Record<
  ChatActivityEvent['type'],
  { label: string; badgeClass: string }
> = {
  'session:started': {
    label: 'Session Started',
    badgeClass: 'bg-info-bg text-info',
  },
  'agent:responded': {
    label: 'Agent Responded',
    badgeClass: 'bg-whisper text-stone',
  },
  'deliverable:produced': {
    label: 'Deliverable',
    badgeClass: 'bg-success-bg text-success',
  },
  'session:completed': {
    label: 'Completed',
    badgeClass: 'bg-accent-dim text-accent-primary',
  },
};

interface ChatActivityPanelProps {
  events: ChatActivityEvent[];
}

export function ChatActivityPanel({ events }: ChatActivityPanelProps) {
  return (
    <Card className="border-whisper">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold text-ink">Chat Activity</CardTitle>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <div className="flex flex-col items-center py-6 text-center">
            <MessageSquare size={24} className="text-stone mb-2" />
            <p className="text-sm text-stone">No recent chat events</p>
          </div>
        ) : (
          <ScrollArea className="h-[320px]">
            <div className="space-y-2">
              {events.map((event, i) => {
                const config = typeConfig[event.type];
                return (
                  <div
                    key={`${event.sessionId}-${event.type}-${i}`}
                    className="rounded-lg border border-whisper p-2.5"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium text-ink truncate max-w-[60%]">
                        {event.sessionTitle || event.sessionId.slice(0, 8)}
                      </span>
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                          config.badgeClass
                        )}
                      >
                        {config.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-stone truncate">
                        {event.userEmail}
                        {event.agentName && ` · ${event.agentName}`}
                      </span>
                      <span className="text-xs text-stone shrink-0 ml-2">
                        {formatDistanceToNow(new Date(event.timestamp), { addSuffix: true })}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}
