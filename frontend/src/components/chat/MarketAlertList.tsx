'use client';

import React, { useState } from 'react';
import { Target, TrendingUp, DollarSign, Banknote, BarChart3, Rocket, Bell } from 'lucide-react';

// ── Types ────────────────────────────────────────────────────────────────────

interface MarketAlert {
  id: string;
  alertType: string;
  severity: string;
  title: string;
  description: string;
  status: 'unread' | 'read' | 'dismissed';
  createdAt: string;
}

interface MarketAlertListProps {
  alerts: MarketAlert[];
  onMarkRead?: (alertId: string) => void;
  onDismiss?: (alertId: string) => void;
}

// ── Visual mappings ──────────────────────────────────────────────────────────

const SEVERITY_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  critical: { bg: '#ef444420', text: '#ef4444', border: '#ef4444' },
  high: { bg: '#f59e0b20', text: '#f59e0b', border: '#f59e0b' },
  medium: { bg: '#3b82f620', text: '#3b82f6', border: '#3b82f6' },
  low: { bg: '#9ca3af20', text: '#9ca3af', border: '#9ca3af' },
};

const TYPE_ICONS: Record<string, React.ReactNode> = {
  new_competitor: <Target size={16} />,
  discussion_spike: <TrendingUp size={16} />,
  pricing_change: <DollarSign size={16} />,
  funding: <Banknote size={16} />,
  score_change: <BarChart3 size={16} />,
  new_launch: <Rocket size={16} />,
};

const TYPE_LABELS: Record<string, string> = {
  new_competitor: 'New Competitor',
  discussion_spike: 'Discussion Spike',
  pricing_change: 'Pricing Change',
  funding: 'Funding Signal',
  score_change: 'Score Change',
  new_launch: 'New Launch',
};

// ── Relative time helper ─────────────────────────────────────────────────────

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  return `${weeks}w ago`;
}

// ── Component ────────────────────────────────────────────────────────────────

export function MarketAlertList({ alerts, onMarkRead, onDismiss }: MarketAlertListProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (alerts.length === 0) {
    return (
      <div
        style={{
          padding: '32px 16px',
          textAlign: 'center',
          fontSize: 13,
          color: 'var(--stone)',
        }}
      >
        No market alerts yet. Enable Market Watch to start monitoring.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {alerts.map((alert) => {
        const sev = SEVERITY_STYLES[alert.severity] || SEVERITY_STYLES.medium;
        const icon = TYPE_ICONS[alert.alertType] || <Bell size={16} />;
        const typeLabel = TYPE_LABELS[alert.alertType] || alert.alertType;
        const isUnread = alert.status === 'unread';
        const isHovered = hoveredId === alert.id;

        return (
          <div
            key={alert.id}
            onMouseEnter={() => setHoveredId(alert.id)}
            onMouseLeave={() => setHoveredId(null)}
            style={{
              display: 'flex',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 8,
              border: `1px solid ${isUnread ? sev.border + '40' : 'var(--whisper)'}`,
              borderLeft: `3px solid ${sev.border}`,
              backgroundColor: isUnread ? sev.bg : 'transparent',
              transition: 'background-color 0.15s ease',
              opacity: alert.status === 'dismissed' ? 0.5 : 1,
            }}
          >
            {/* Type icon */}
            <div style={{ lineHeight: 1, paddingTop: 2, flexShrink: 0, display: 'flex', alignItems: 'center', color: 'var(--stone)' }}>
              {icon}
            </div>

            {/* Content */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                {/* Severity badge */}
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    padding: '1px 6px',
                    borderRadius: 3,
                    backgroundColor: sev.bg,
                    color: sev.text,
                  }}
                >
                  {alert.severity}
                </span>

                {/* Type label */}
                <span style={{ fontSize: 10, color: 'var(--stone)' }}>
                  {typeLabel}
                </span>

                {/* Timestamp */}
                <span style={{ fontSize: 10, color: 'var(--stone)', marginLeft: 'auto', flexShrink: 0 }}>
                  {timeAgo(alert.createdAt)}
                </span>
              </div>

              {/* Title */}
              <div
                style={{
                  fontSize: 13,
                  fontWeight: isUnread ? 600 : 400,
                  color: 'var(--ink)',
                  lineHeight: 1.4,
                  marginBottom: 2,
                }}
              >
                {alert.title}
              </div>

              {/* Description (truncated) */}
              <div
                style={{
                  fontSize: 12,
                  color: 'var(--stone)',
                  lineHeight: 1.4,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                }}
              >
                {alert.description}
              </div>

              {/* Actions (visible on hover or for unread) */}
              {(isHovered || isUnread) && alert.status !== 'dismissed' && (
                <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                  {isUnread && onMarkRead && (
                    <button
                      onClick={() => onMarkRead(alert.id)}
                      style={{
                        fontSize: 11,
                        fontWeight: 500,
                        color: 'var(--accent)',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      Mark read
                    </button>
                  )}
                  {onDismiss && (
                    <button
                      onClick={() => onDismiss(alert.id)}
                      style={{
                        fontSize: 11,
                        fontWeight: 500,
                        color: 'var(--stone)',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Unread indicator dot */}
            {isUnread && (
              <div
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  backgroundColor: sev.text,
                  flexShrink: 0,
                  marginTop: 4,
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
