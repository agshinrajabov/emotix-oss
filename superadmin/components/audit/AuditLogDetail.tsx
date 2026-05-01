'use client';

import { Modal } from '@/components/shared';
import { Separator } from '@/components/ui/separator';
import type { AuditLogEntry } from '@/types';
import { formatDateTime } from '@/lib/utils/format';

interface AuditLogDetailProps {
  entry: AuditLogEntry | null;
  open: boolean;
  onClose: () => void;
}

export function AuditLogDetail({ entry, open, onClose }: AuditLogDetailProps) {
  if (!entry) return null;

  return (
    <Modal open={open} onClose={onClose} title="Audit Log Detail" size="lg">
      <div className="space-y-4">
        {/* Meta */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-xs text-stone">Action</p>
            <p className="text-sm font-medium text-ink">{entry.action}</p>
          </div>
          <div>
            <p className="text-xs text-stone">Admin</p>
            <p className="text-sm font-medium text-ink">{entry.adminEmail}</p>
          </div>
          <div>
            <p className="text-xs text-stone">Target</p>
            <p className="text-sm font-medium text-ink">
              {entry.targetType}: {entry.targetId || '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-stone">Timestamp</p>
            <p className="text-sm font-medium text-ink">{formatDateTime(entry.createdAt)}</p>
          </div>
        </div>

        {/* Before/After Diff */}
        {(entry.before || entry.after) && (
          <>
            <Separator className="bg-whisper" />
            <div className="grid grid-cols-2 gap-4">
              {entry.before && (
                <div>
                  <p className="text-xs font-semibold text-error mb-2">Before</p>
                  <pre className="text-xs bg-error-bg rounded-lg p-3 overflow-auto max-h-48 text-ink">
                    {JSON.stringify(entry.before, null, 2)}
                  </pre>
                </div>
              )}
              {entry.after && (
                <div>
                  <p className="text-xs font-semibold text-success mb-2">After</p>
                  <pre className="text-xs bg-success-bg rounded-lg p-3 overflow-auto max-h-48 text-ink">
                    {JSON.stringify(entry.after, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </>
        )}

        {/* Raw Metadata */}
        {entry.metadata && (
          <>
            <Separator className="bg-whisper" />
            <div>
              <p className="text-xs font-semibold text-stone mb-2">Metadata</p>
              <pre className="text-xs bg-accent-dim/30 rounded-lg p-3 overflow-auto max-h-32 text-ink">
                {JSON.stringify(entry.metadata, null, 2)}
              </pre>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
