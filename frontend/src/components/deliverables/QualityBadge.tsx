'use client';

import { useState } from 'react';
import { QualityReviewModal } from './QualityReviewModal';

interface QualityBadgeProps {
  score: number | null | undefined;
  level: 'excellent' | 'good' | 'fair' | 'poor' | null | undefined;
  reviewFeedback?: {
    strengths: string[];
    improvements: string[];
    summary: string;
    criteria: { name: string; met: boolean; note?: string }[];
  } | null;
  reviewedAt?: string | null;
  autoReviewed?: boolean;
}

/**
 * ✅ Quality Badge Component
 * Shows quality score with color coding and opens detailed review on click
 */
export function QualityBadge({ score, level, reviewFeedback, reviewedAt, autoReviewed }: QualityBadgeProps) {
  const [showModal, setShowModal] = useState(false);

  // Don't show badge if no score
  if (!score || !level) {
    return null;
  }

  const getBadgeStyle = (level: string) => {
    switch (level) {
      case 'excellent':
        return {
          background: '#dcfce7',
          border: '1px solid #86efac',
          color: '#15803d',
          icon: '✅',
          emoji: '🟢',
        };
      case 'good':
        return {
          background: '#dbeafe',
          border: '1px solid #93c5fd',
          color: '#1e40af',
          icon: '👍',
          emoji: '🔵',
        };
      case 'fair':
        return {
          background: '#fef3c7',
          border: '1px solid #fde047',
          color: '#a16207',
          icon: '⚠️',
          emoji: '🟡',
        };
      case 'poor':
        return {
          background: '#fee2e2',
          border: '1px solid #fecaca',
          color: '#991b1b',
          icon: '❌',
          emoji: '🔴',
        };
      default:
        return {
          background: '#f3f4f6',
          border: '1px solid #d1d5db',
          color: '#6b7280',
          icon: '❓',
          emoji: '⚪',
        };
    }
  };

  const badgeStyle = getBadgeStyle(level);

  return (
    <>
      <div
        onClick={() => setShowModal(true)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '4px 10px',
          borderRadius: '12px',
          fontSize: '11px',
          fontWeight: 600,
          fontFamily: 'Inter, sans-serif',
          cursor: 'pointer',
          transition: 'all 0.2s',
          ...badgeStyle,
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.05)';
          e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
          e.currentTarget.style.boxShadow = 'none';
        }}
        title="Click to view quality review"
      >
        <span>{badgeStyle.emoji}</span>
        <span>Quality: {score}/100</span>
      </div>

      {/* Quality Review Modal */}
      {showModal && reviewFeedback && (
        <QualityReviewModal
          score={score}
          level={level}
          feedback={reviewFeedback}
          reviewedAt={reviewedAt}
          autoReviewed={autoReviewed}
          onClose={() => setShowModal(false)}
        />
      )}
    </>
  );
}

