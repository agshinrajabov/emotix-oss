'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Users } from 'lucide-react';
import type { ActiveUser } from '@/lib/services/websocket';
import { formatDistanceToNow } from 'date-fns';

interface ActiveUsersPanelProps {
  users: ActiveUser[];
}

export function ActiveUsersPanel({ users }: ActiveUsersPanelProps) {
  return (
    <Card className="border-whisper">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold text-ink">Active Users</CardTitle>
          <div className="flex items-center gap-1.5 text-xs text-success font-medium">
            <span className="h-2 w-2 rounded-full bg-success animate-pulse" />
            {users.length} online
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {users.length === 0 ? (
          <div className="flex flex-col items-center py-6 text-center">
            <Users size={24} className="text-stone mb-2" />
            <p className="text-sm text-stone">No users currently online</p>
          </div>
        ) : (
          <ScrollArea className="h-[320px]">
            <div className="space-y-2">
              {users.map((user) => (
                <div
                  key={user.userId}
                  className="flex items-center gap-3 rounded-lg p-2 hover:bg-accent-dim/30"
                >
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-accent-dim text-accent-primary text-xs">
                      {(user.name || user.email)?.[0]?.toUpperCase() || '?'}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-ink truncate">
                      {user.name || user.email}
                    </p>
                    <p className="text-xs text-stone truncate">
                      {user.currentAction || 'Browsing'}
                    </p>
                  </div>
                  <span className="text-xs text-stone whitespace-nowrap">
                    {formatDistanceToNow(new Date(user.connectedAt), { addSuffix: false })}
                  </span>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}
