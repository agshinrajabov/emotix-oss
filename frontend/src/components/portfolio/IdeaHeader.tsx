'use client';

import { Star, Archive, Share2, FileDown, ArrowLeft } from 'lucide-react';
import Link from 'next/link';

function scoreColor(score: number): string {
  if (score <= 3) return '#ef4444';
  if (score <= 5) return '#f59e0b';
  if (score <= 7) return '#3b82f6';
  return '#22c55e';
}

function scoreBg(score: number): string {
  if (score <= 3) return 'rgba(239, 68, 68, 0.08)';
  if (score <= 5) return 'rgba(245, 158, 11, 0.08)';
  if (score <= 7) return 'rgba(59, 130, 246, 0.08)';
  return 'rgba(34, 197, 94, 0.08)';
}

interface IdeaHeaderProps {
  idea: {
    id: string;
    name: string;
    overallScore: number | null;
    overallLabel: string | null;
    starred: boolean;
    status: string;
  };
  onStar?: () => void;
  onArchive?: () => void;
  onShare?: () => void;
  onExport?: () => void;
}

export function IdeaHeader({ idea, onStar, onArchive, onShare, onExport }: IdeaHeaderProps) {
  const score = idea.overallScore ?? 0;

  return (
    <div style={{ marginBottom: 24 }}>
      <Link href="/portfolio" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--stone)', textDecoration: 'none', marginBottom: 16 }}>
        <ArrowLeft size={14} />
        Back to Portfolio
      </Link>

      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--ink)', margin: '0 0 8px' }}>{idea.name}</h1>
          {idea.status === 'archived' && (
            <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 4, backgroundColor: 'rgba(107, 114, 128, 0.1)', color: 'var(--stone)' }}>
              Archived
            </span>
          )}
        </div>

        {/* Score badge */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '10px 16px', borderRadius: 12, backgroundColor: scoreBg(score), flexShrink: 0 }}>
          <span style={{ fontSize: 36, fontWeight: 700, color: scoreColor(score), lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{score}</span>
          <span style={{ fontSize: 11, color: scoreColor(score), fontWeight: 600, marginTop: 2 }}>/10 {idea.overallLabel}</span>
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        {[
          { icon: Star, label: idea.starred ? 'Starred' : 'Star', onClick: onStar, fill: idea.starred ? '#f59e0b' : 'none', stroke: idea.starred ? '#f59e0b' : 'var(--stone)' },
          { icon: Archive, label: idea.status === 'archived' ? 'Unarchive' : 'Archive', onClick: onArchive },
          { icon: Share2, label: 'Share', onClick: onShare },
          { icon: FileDown, label: 'Export', onClick: onExport },
        ].map(btn => (
          <button
            key={btn.label}
            onClick={btn.onClick}
            style={{
              display: 'flex', alignItems: 'center', gap: 5, padding: '5px 12px',
              borderRadius: 6, border: '1px solid var(--whisper)', backgroundColor: 'transparent',
              cursor: 'pointer', fontSize: 12, fontWeight: 500, color: 'var(--stone)',
              transition: 'background-color 0.15s',
            }}
          >
            <btn.icon size={14} fill={(btn as any).fill ?? 'none'} stroke={(btn as any).stroke ?? 'currentColor'} />
            {btn.label}
          </button>
        ))}
      </div>
    </div>
  );
}
