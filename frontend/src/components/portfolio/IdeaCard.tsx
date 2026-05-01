'use client';

import { Star, MoreHorizontal, Archive, RotateCcw, Share2, FileDown, Trash2 } from 'lucide-react';
import { useState } from 'react';

interface IdeaScores {
  demandStrength?: { score: number };
  competitionDensity?: { score: number };
  willingnessToPay?: { score: number };
  marketTiming?: { score: number };
  accessibility?: { score: number };
}

interface IdeaCardProps {
  idea: {
    projectId: string;
    projectName: string;
    latestValidation: {
      overallScore: number | null;
      overallLabel: string | null;
      evidenceCount: number;
      createdAt: string;
      scores?: IdeaScores;
    };
    stage: string;
    starred: boolean;
    status: string;
    notes: string | null;
    marketWatchEnabled: boolean;
  };
  selected?: boolean;
  onSelect?: () => void;
  onStar?: () => void;
  onArchive?: () => void;
  onDelete?: () => void;
}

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

function MiniBar({ score, label }: { score: number; label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }} title={`${label}: ${score}/10`}>
      <span style={{ fontSize: 9, color: 'var(--stone)', width: 55, flexShrink: 0, opacity: 0.7 }}>{label}</span>
      <div style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: 'var(--whisper)' }}>
        <div style={{ width: `${(score / 10) * 100}%`, height: '100%', borderRadius: 2, backgroundColor: scoreColor(score), transition: 'width 0.3s' }} />
      </div>
      <span style={{ fontSize: 9, fontWeight: 600, color: scoreColor(score), width: 16, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{score}</span>
    </div>
  );
}

function relativeTime(date: string): string {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

export function IdeaCard({ idea, selected, onSelect, onStar, onArchive, onDelete }: IdeaCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const score = idea.latestValidation.overallScore ?? 0;
  const scores = idea.latestValidation.scores;

  return (
    <div
      style={{
        border: selected ? '2px solid var(--accent)' : '1px solid var(--whisper)',
        borderRadius: 12, padding: 16, backgroundColor: 'var(--paper)',
        transition: 'border-color 0.15s, box-shadow 0.15s',
        position: 'relative',
      }}
      onMouseEnter={e => (e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04)')}
      onMouseLeave={e => (e.currentTarget.style.boxShadow = 'none')}
    >
      {/* Header: Name + Score + Actions */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
        {/* Selection checkbox */}
        {onSelect && (
          <input
            type="checkbox"
            checked={selected}
            onChange={onSelect}
            style={{ marginTop: 3, accentColor: 'var(--accent)', cursor: 'pointer' }}
          />
        )}

        {/* Name + stage */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <a href={`/portfolio/${idea.projectId}`} style={{ textDecoration: 'none' }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {idea.projectName}
            </div>
          </a>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <span style={{
              fontSize: 10, fontWeight: 600, textTransform: 'capitalize',
              padding: '1px 6px', borderRadius: 4,
              backgroundColor: 'rgba(97, 114, 243, 0.08)', color: 'var(--accent)',
            }}>
              {idea.stage}
            </span>
            {idea.marketWatchEnabled && (
              <span style={{ fontSize: 10, fontWeight: 500, color: '#059669', backgroundColor: 'rgba(5, 150, 105, 0.08)', padding: '1px 6px', borderRadius: 4 }}>
                Monitoring
              </span>
            )}
            <span style={{ fontSize: 10, color: 'var(--stone)', opacity: 0.6 }}>
              {relativeTime(idea.latestValidation.createdAt)}
            </span>
          </div>
        </div>

        {/* Score badge */}
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          padding: '6px 10px', borderRadius: 8, backgroundColor: scoreBg(score),
        }}>
          <span style={{ fontSize: 20, fontWeight: 700, color: scoreColor(score), lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{score}</span>
          <span style={{ fontSize: 9, color: scoreColor(score), fontWeight: 500 }}>/10</span>
        </div>

        {/* Star */}
        <button onClick={onStar} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}>
          <Star size={16} fill={idea.starred ? '#f59e0b' : 'none'} stroke={idea.starred ? '#f59e0b' : 'var(--stone)'} />
        </button>

        {/* Menu */}
        <div style={{ position: 'relative' }}>
          <button onClick={() => setMenuOpen(!menuOpen)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: 'var(--stone)' }}>
            <MoreHorizontal size={16} />
          </button>
          {menuOpen && (
            <div style={{
              position: 'absolute', right: 0, top: 24, zIndex: 10,
              backgroundColor: 'var(--paper)', border: '1px solid var(--whisper)',
              borderRadius: 8, padding: 4, minWidth: 160, boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
            }}>
              {[
                { icon: RotateCcw, label: 'Re-validate', action: () => { window.location.href = `/chat/${idea.projectId}`; } },
                { icon: FileDown, label: 'Export PDF', action: () => {} },
                { icon: Share2, label: 'Share', action: () => {} },
                { icon: Archive, label: idea.status === 'archived' ? 'Unarchive' : 'Archive', action: () => { onArchive?.(); setMenuOpen(false); } },
                { icon: Trash2, label: 'Delete', action: () => { if (confirm('Delete this idea?')) { onDelete?.(); } setMenuOpen(false); }, danger: true },
              ].map(item => (
                <button
                  key={item.label}
                  onClick={item.action}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                    padding: '6px 10px', border: 'none', background: 'none', cursor: 'pointer',
                    fontSize: 12, color: (item as any).danger ? '#ef4444' : 'var(--ink)',
                    borderRadius: 4, textAlign: 'left',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--whisper)')}
                  onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}
                >
                  <item.icon size={13} />
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Dimension mini-bars */}
      {scores && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 10 }}>
          <MiniBar score={scores.demandStrength?.score ?? 0} label="Demand" />
          <MiniBar score={scores.competitionDensity?.score ?? 0} label="Openness" />
          <MiniBar score={scores.willingnessToPay?.score ?? 0} label="WTP" />
          <MiniBar score={scores.marketTiming?.score ?? 0} label="Timing" />
          <MiniBar score={scores.accessibility?.score ?? 0} label="Access" />
        </div>
      )}

      {/* Footer: evidence count */}
      <div style={{ fontSize: 10, color: 'var(--stone)', opacity: 0.6 }}>
        {idea.latestValidation.evidenceCount} evidence items
      </div>
    </div>
  );
}
