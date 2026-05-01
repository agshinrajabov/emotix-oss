'use client';

import { cn } from '@/lib/utils';
import type { AuditLogEntry } from '@/types';
import { formatDistanceToNow } from 'date-fns';
import { Shield, UserX, Settings, Edit, Trash2, Plus } from 'lucide-react';

const actionIcons: Record<string, React.ElementType> = {
  ban_user: UserX,
  update_settings: Settings,
  update_user: Edit,
  delete_user: Trash2,
  create: Plus,
};

const actionColors: Record<string, string> = {
  ban_user: 'bg-error-bg text-error',
  delete_user: 'bg-error-bg text-error',
  update_settings: 'bg-accent-dim text-accent-primary',
  update_user: 'bg-warning-bg text-warning',
  create: 'bg-success-bg text-success',
};

interface AuditTimelineProps {
  entries: AuditLogEntry[];
  onEntryClick?: (entry: AuditLogEntry) => void;
  className?: string;
}

export function AuditTimeline({ entries, onEntryClick, className }: AuditTimelineProps) {
  return (
    <div className={cn('relative space-y-0', className)}>
      {/* Vertical line */}
      <div className="absolute left-4 top-2 bottom-2 w-px bg-whisper" />

      {entries.map((entry, i) => {
        const Icon = actionIcons[entry.action] || Shield;
        const colorClass = actionColors[entry.action] || 'bg-accent-dim text-stone';

        return (
          <div
            key={entry._id}
            className={cn(
              'relative flex items-start gap-3 py-2.5 pl-1',
              onEntryClick && 'cursor-pointer hover:bg-accent-dim/20 rounded-lg'
            )}
            onClick={() => onEntryClick?.(entry)}
          >
            <div className={cn('relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full', colorClass)}>
              <Icon size={14} />
            </div>
            <div className="flex-1 min-w-0 pt-0.5">
              <p className="text-sm text-ink">
                <span className="font-medium">{entry.adminEmail}</span>{' '}
                <span className="text-stone">{entry.action.replace(/_/g, ' ')}</span>
                {entry.targetType && (
                  <span className="text-stone"> on {entry.targetType}</span>
                )}
              </p>
              <p className="text-xs text-stone mt-0.5">
                {formatDistanceToNow(new Date(entry.createdAt), { addSuffix: true })}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
