'use client';

import { motion } from 'framer-motion';
import { ChevronRight, Sparkles, Users, Lightbulb, Table2, BarChart3, UserCircle,
  Route, Grid3x3, CheckCircle, Star, Layout, LineChart, GitBranch, Database,
  FileText, Zap, Link, Brain } from 'lucide-react';
import type { Message } from '@/lib/api/sessions';
import type { CardPreviewConfig } from '@/lib/constants/cardPreviewConfig';

const ICON_MAP: Record<string, any> = {
  Sparkles, Users, Lightbulb, Table2, BarChart3, UserCircle,
  Route, Grid3x3, CheckCircle, Star, Layout, LineChart, GitBranch, Database,
  FileText, Zap, Link, Brain,
};

interface CompactCardPreviewProps {
  message: Message;
  config: CardPreviewConfig;
  isExpanded: boolean;
  onToggle: () => void;
}

export function CompactCardPreview({ message, config, isExpanded, onToggle }: CompactCardPreviewProps) {
  const IconComponent = ICON_MAP[config.icon] ?? FileText;

  const isDataMissing = !message.cardData;
  let headline: string;
  let keyMetric: string | null;

  try {
    headline = config.headlineExtractor(message.cardData) || 'View details';
  } catch {
    headline = 'View details';
  }

  try {
    keyMetric = config.keyMetricExtractor(message.cardData);
  } catch {
    keyMetric = null;
  }

  // Streaming state: show skeleton
  if (message.status === 'streaming') {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '12px 16px',
          borderRadius: 10,
          border: '1px solid var(--whisper)',
          backgroundColor: 'var(--paper)',
          minHeight: 56,
          cursor: 'default',
        }}
      >
        <IconComponent size={20} color="var(--stone)" />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--stone)', fontWeight: 600 }}>
            {config.label}
          </span>
          <motion.div
            animate={{ opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
            style={{ height: 12, width: '60%', borderRadius: 4, backgroundColor: 'var(--whisper)' }}
          />
        </div>
        <span style={{ fontSize: 12, color: 'var(--stone)', fontStyle: 'italic' }}>Generating...</span>
      </div>
    );
  }

  return (
    <button
      onClick={onToggle}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        width: '100%',
        padding: '12px 16px',
        borderRadius: 10,
        border: '1px solid var(--whisper)',
        backgroundColor: 'var(--paper)',
        cursor: 'pointer',
        fontFamily: 'inherit',
        textAlign: 'left',
        minHeight: 56,
        transition: 'border-color 0.15s, background-color 0.15s',
      }}
    >
      {/* Card type icon */}
      <IconComponent size={20} color="var(--accent)" />

      {/* Label + Headline */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--stone)', fontWeight: 600 }}>
          {config.label}
        </span>
        <span
          style={{
            fontSize: 13,
            color: 'var(--ink)',
            lineHeight: 1.4,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {headline}
        </span>
      </div>

      {/* Data missing indicator */}
      {isDataMissing && (
        <span style={{ fontSize: 12, color: '#f59e0b', flexShrink: 0 }} title="Card data incomplete">
          ⚠
        </span>
      )}

      {/* Key metric */}
      {keyMetric && (
        <span
          style={{
            fontSize: 11,
            color: 'var(--stone)',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          {keyMetric}
        </span>
      )}

      {/* Expand chevron */}
      <motion.div
        animate={{ rotate: isExpanded ? 90 : 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        style={{ flexShrink: 0 }}
      >
        <ChevronRight size={16} color="var(--stone)" />
      </motion.div>
    </button>
  );
}
