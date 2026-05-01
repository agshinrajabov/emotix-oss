'use client';

import { motion } from 'framer-motion';
import {
  AlertTriangle,
  TrendingUp,
  DollarSign,
  Rocket,
  Eye,
  Check,
  X,
  ExternalLink,
} from 'lucide-react';
import type { CompetitorAlertData } from '@/lib/api/competitorAlerts';

interface CompetitorAlertCardProps {
  alert: CompetitorAlertData;
  onUpdateStatus: (alertId: string, status: string) => void;
}

const SIGNIFICANCE_STYLES: Record<string, { bg: string; color: string; label: string }> = {
  critical: { bg: 'var(--error)', color: 'var(--paper)', label: 'Critical' },
  high: { bg: '#f97316', color: 'var(--paper)', label: 'High' },
  medium: { bg: 'var(--warning)', color: 'var(--ink)', label: 'Medium' },
  low: { bg: 'var(--stone)', color: 'var(--paper)', label: 'Low' },
};

const CHANGE_TYPE_ICONS: Record<string, React.ReactNode> = {
  pricing_change: <DollarSign size={14} />,
  new_feature: <Rocket size={14} />,
  funding_round: <TrendingUp size={14} />,
  product_launch: <Rocket size={14} />,
  default: <AlertTriangle size={14} />,
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

export function CompetitorAlertCard({ alert, onUpdateStatus }: CompetitorAlertCardProps) {
  const sig = SIGNIFICANCE_STYLES[alert.significance] || SIGNIFICANCE_STYLES.low;
  const icon = CHANGE_TYPE_ICONS[alert.changeType] || CHANGE_TYPE_ICONS.default;
  const isUnread = alert.status === 'new';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        background: 'var(--paper)',
        border: `1px solid ${isUnread ? 'var(--accent)' : 'var(--whisper)'}`,
        borderRadius: 10,
        padding: '14px 16px',
        transition: 'border-color 0.2s ease',
      }}
    >
      {/* Header: badge + competitor + time */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 3,
            padding: '2px 8px',
            borderRadius: 4,
            fontSize: 11,
            fontWeight: 600,
            background: sig.bg,
            color: sig.color,
          }}
        >
          {sig.label}
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: 'var(--stone)', fontSize: 12 }}>
          {icon}
          {alert.changeType.replace(/_/g, ' ')}
        </span>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--stone)' }}>
          {timeAgo(alert.detectedAt)}
        </span>
      </div>

      {/* Title */}
      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>
        {alert.competitorName}
      </div>
      <p style={{ fontSize: 13, color: 'var(--stone)', margin: '0 0 10px 0', lineHeight: 1.5 }}>
        {alert.description.length > 200 ? alert.description.slice(0, 200) + '...' : alert.description}
      </p>

      {/* Actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {alert.sourceUrl && (
          <a
            href={alert.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
              fontSize: 12,
              color: 'var(--accent)',
              textDecoration: 'none',
            }}
          >
            <ExternalLink size={12} />
            Source
          </a>
        )}
        <div style={{ flex: 1 }} />
        {alert.status === 'new' && (
          <ActionButton
            icon={<Eye size={12} />}
            label="Viewed"
            onClick={() => onUpdateStatus(alert.id, 'viewed')}
          />
        )}
        {(alert.status === 'new' || alert.status === 'viewed') && (
          <ActionButton
            icon={<Check size={12} />}
            label="Ack"
            onClick={() => onUpdateStatus(alert.id, 'acknowledged')}
          />
        )}
        {alert.status !== 'dismissed' && (
          <ActionButton
            icon={<X size={12} />}
            label="Dismiss"
            onClick={() => onUpdateStatus(alert.id, 'dismissed')}
            muted
          />
        )}
      </div>
    </motion.div>
  );
}

function ActionButton({
  icon,
  label,
  onClick,
  muted,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  muted?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 3,
        padding: '4px 8px',
        fontSize: 11,
        fontWeight: 500,
        color: muted ? 'var(--stone)' : 'var(--accent)',
        background: 'transparent',
        border: `1px solid ${muted ? 'var(--whisper)' : 'var(--accent)'}`,
        borderRadius: 5,
        cursor: 'pointer',
      }}
    >
      {icon}
      {label}
    </button>
  );
}
