'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Share2, Check, Link2Off, MoreHorizontal, FileText, FileDown } from 'lucide-react';
import { exportSession, shareSession } from '@/lib/api/sessions';

interface SessionActionsProps {
  sessionId: string;
  sessionName: string;
}

export function SessionActions({ sessionId, sessionName }: SessionActionsProps) {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState<'pdf' | 'markdown' | null>(null);
  const [shareState, setShareState] = useState<'idle' | 'sharing' | 'copied'>('idle');
  const [isShared, setIsShared] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const handleExport = useCallback(async (format: 'pdf' | 'markdown') => {
    if (exporting) return;
    setExporting(format);
    try {
      const blob = await exportSession(sessionId, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const ext = format === 'pdf' ? 'pdf' : 'md';
      const safeName = sessionName.replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 50);
      a.download = `${safeName}_report.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(`Failed to export session as ${format}:`, err);
    } finally {
      setExporting(null);
      setOpen(false);
    }
  }, [sessionId, sessionName, exporting]);

  const handleShare = useCallback(async () => {
    if (shareState !== 'idle') return;
    setShareState('sharing');
    try {
      const { shareUrl, isPublic } = await shareSession(sessionId, true);
      await navigator.clipboard.writeText(shareUrl);
      setShareState('copied');
      setIsShared(isPublic);
      setTimeout(() => setShareState('idle'), 2500);
    } catch (err) {
      console.error('Failed to share session:', err);
      setShareState('idle');
    }
    setOpen(false);
  }, [sessionId, shareState]);

  const handleRevokeShare = useCallback(async () => {
    try {
      await shareSession(sessionId, false);
      setIsShared(false);
    } catch (err) {
      console.error('Failed to revoke share:', err);
    }
    setOpen(false);
  }, [sessionId]);

  return (
    <div ref={menuRef} style={{ position: 'relative' }}>
      {/* Trigger button */}
      <button
        onClick={() => setOpen((o) => !o)}
        title="Session actions"
        style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          border: '1px solid var(--whisper)',
          backgroundColor: open ? 'var(--whisper)' : 'transparent',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--stone)',
          transition: 'background-color 0.15s',
        }}
        onMouseEnter={(e) => {
          if (!open) (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--whisper)';
        }}
        onMouseLeave={(e) => {
          if (!open) (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent';
        }}
      >
        <MoreHorizontal size={16} />
      </button>

      {/* Dropdown menu */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.12 }}
            style={{
              position: 'absolute',
              top: 'calc(100% + 6px)',
              right: 0,
              backgroundColor: 'var(--paper)',
              border: '1px solid var(--whisper)',
              borderRadius: 10,
              padding: 4,
              minWidth: 180,
              zIndex: 100,
              boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
            }}
          >
            {/* Export as PDF */}
            <MenuItem
              icon={<FileText size={14} />}
              label={exporting === 'pdf' ? 'Exporting...' : 'Export as PDF'}
              disabled={exporting !== null}
              onClick={() => handleExport('pdf')}
            />

            {/* Export as Markdown */}
            <MenuItem
              icon={<FileDown size={14} />}
              label={exporting === 'markdown' ? 'Exporting...' : 'Export as Markdown'}
              disabled={exporting !== null}
              onClick={() => handleExport('markdown')}
            />

            {/* Divider */}
            <div style={{ height: 1, backgroundColor: 'var(--whisper)', margin: '4px 0' }} />

            {/* Share session */}
            <MenuItem
              icon={shareState === 'copied' ? <Check size={14} /> : <Share2 size={14} />}
              label={
                shareState === 'copied'
                  ? 'Link copied!'
                  : shareState === 'sharing'
                    ? 'Generating link...'
                    : 'Share session'
              }
              disabled={shareState !== 'idle'}
              onClick={handleShare}
              highlight={shareState === 'copied'}
            />

            {/* Revoke share (only if already shared) */}
            {isShared && (
              <MenuItem
                icon={<Link2Off size={14} />}
                label="Revoke share link"
                onClick={handleRevokeShare}
                danger
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---- Menu item helper ----

function MenuItem({
  icon,
  label,
  onClick,
  disabled = false,
  danger = false,
  highlight = false,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  highlight?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        width: '100%',
        padding: '8px 10px',
        textAlign: 'left',
        background: 'none',
        border: 'none',
        cursor: disabled ? 'not-allowed' : 'pointer',
        fontSize: 13,
        color: highlight
          ? 'var(--success)'
          : danger
            ? 'var(--error)'
            : 'var(--ink)',
        borderRadius: 6,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        opacity: disabled && !highlight ? 0.6 : 1,
        fontWeight: highlight ? 500 : 400,
        transition: 'background-color 0.12s',
      }}
      onMouseEnter={(e) => {
        if (!disabled) (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--whisper)';
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent';
      }}
    >
      {icon}
      {label}
    </button>
  );
}
