'use client';

import { X, CheckCircle, AlertCircle } from 'lucide-react';

interface QualityReviewModalProps {
  score: number;
  level: 'excellent' | 'good' | 'fair' | 'poor';
  feedback: {
    strengths: string[];
    improvements: string[];
    summary: string;
    criteria: { name: string; met: boolean; note?: string }[];
  };
  reviewedAt?: string | null;
  autoReviewed?: boolean;
  onClose: () => void;
}

/**
 * ✅ Quality Review Modal
 * Shows detailed AI review feedback
 */
export function QualityReviewModal({
  score,
  level,
  feedback,
  reviewedAt,
  autoReviewed,
  onClose,
}: QualityReviewModalProps) {
  const getLevelColor = (level: string) => {
    switch (level) {
      case 'excellent':
        return '#15803d';
      case 'good':
        return '#1e40af';
      case 'fair':
        return '#a16207';
      case 'poor':
        return '#991b1b';
      default:
        return '#6b7280';
    }
  };

  const getLevelBg = (level: string) => {
    switch (level) {
      case 'excellent':
        return '#dcfce7';
      case 'good':
        return '#dbeafe';
      case 'fair':
        return '#fef3c7';
      case 'poor':
        return '#fee2e2';
      default:
        return '#f3f4f6';
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '20px',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          maxWidth: '600px',
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 24px',
            borderBottom: '1px solid #e7e7e9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <h3
              style={{
                margin: 0,
                fontSize: '18px',
                fontWeight: 600,
                fontFamily: 'Inter, sans-serif',
                color: '#0f1013',
              }}
            >
              Quality Review
            </h3>
            {autoReviewed && (
              <p
                style={{
                  margin: '4px 0 0',
                  fontSize: '12px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                }}
              >
                AI-powered quality assessment
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '8px',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background 0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#f3f4f6';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <X style={{ width: '20px', height: '20px', color: '#636466' }} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '24px' }}>
          {/* Score Card */}
          <div
            style={{
              padding: '20px',
              borderRadius: '8px',
              backgroundColor: getLevelBg(level),
              border: `2px solid ${getLevelColor(level)}`,
              marginBottom: '24px',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                fontSize: '48px',
                fontWeight: 700,
                fontFamily: 'Inter, sans-serif',
                color: getLevelColor(level),
                marginBottom: '8px',
              }}
            >
              {score}/100
            </div>
            <div
              style={{
                fontSize: '16px',
                fontWeight: 600,
                fontFamily: 'Inter, sans-serif',
                color: getLevelColor(level),
                textTransform: 'uppercase',
                letterSpacing: '1px',
              }}
            >
              {level}
            </div>
          </div>

          {/* Summary */}
          <div style={{ marginBottom: '24px' }}>
            <h4
              style={{
                margin: '0 0 12px',
                fontSize: '14px',
                fontWeight: 600,
                fontFamily: 'Inter, sans-serif',
                color: '#0f1013',
              }}
            >
              Summary
            </h4>
            <p
              style={{
                margin: 0,
                fontSize: '13px',
                fontFamily: 'Inter, sans-serif',
                color: '#636466',
                lineHeight: '1.6',
              }}
            >
              {feedback.summary}
            </p>
          </div>

          {/* Strengths */}
          {feedback.strengths.length > 0 && (
            <div style={{ marginBottom: '24px' }}>
              <h4
                style={{
                  margin: '0 0 12px',
                  fontSize: '14px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span style={{ fontSize: '16px' }}>💪</span>
                Strengths
              </h4>
              <ul
                style={{
                  margin: 0,
                  padding: '0 0 0 24px',
                  listStyle: 'none',
                }}
              >
                {feedback.strengths.map((strength, i) => (
                  <li
                    key={i}
                    style={{
                      fontSize: '13px',
                      fontFamily: 'Inter, sans-serif',
                      color: '#15803d',
                      lineHeight: '1.6',
                      marginBottom: '8px',
                      paddingLeft: '20px',
                      position: 'relative',
                    }}
                  >
                    <CheckCircle
                      style={{
                        width: '14px',
                        height: '14px',
                        position: 'absolute',
                        left: 0,
                        top: '3px',
                      }}
                    />
                    {strength}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Improvements */}
          {feedback.improvements.length > 0 && (
            <div style={{ marginBottom: '24px' }}>
              <h4
                style={{
                  margin: '0 0 12px',
                  fontSize: '14px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span style={{ fontSize: '16px' }}>🔧</span>
                Areas for Improvement
              </h4>
              <ul
                style={{
                  margin: 0,
                  padding: '0 0 0 24px',
                  listStyle: 'none',
                }}
              >
                {feedback.improvements.map((improvement, i) => (
                  <li
                    key={i}
                    style={{
                      fontSize: '13px',
                      fontFamily: 'Inter, sans-serif',
                      color: '#a16207',
                      lineHeight: '1.6',
                      marginBottom: '8px',
                      paddingLeft: '20px',
                      position: 'relative',
                    }}
                  >
                    <AlertCircle
                      style={{
                        width: '14px',
                        height: '14px',
                        position: 'absolute',
                        left: 0,
                        top: '3px',
                      }}
                    />
                    {improvement}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Criteria */}
          {feedback.criteria.length > 0 && (
            <div>
              <h4
                style={{
                  margin: '0 0 12px',
                  fontSize: '14px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span style={{ fontSize: '16px' }}>✅</span>
                Quality Criteria
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {feedback.criteria.map((criterion, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '10px 12px',
                      backgroundColor: criterion.met ? '#f0fdf4' : '#fef2f2',
                      border: `1px solid ${criterion.met ? '#bbf7d0' : '#fecaca'}`,
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontFamily: 'Inter, sans-serif',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                      }}
                    >
                      <span style={{ fontSize: '14px', flexShrink: 0 }}>{criterion.met ? '✅' : '❌'}</span>
                      <div style={{ flex: 1 }}>
                        <div
                          style={{
                            fontWeight: 500,
                            color: criterion.met ? '#15803d' : '#991b1b',
                            marginBottom: criterion.note ? '4px' : 0,
                          }}
                        >
                          {criterion.name}
                        </div>
                        {criterion.note && (
                          <div style={{ color: criterion.met ? '#166534' : '#7f1d1d', fontSize: '11px' }}>
                            {criterion.note}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Timestamp */}
          {reviewedAt && (
            <div
              style={{
                marginTop: '24px',
                paddingTop: '16px',
                borderTop: '1px solid #e7e7e9',
                fontSize: '11px',
                fontFamily: 'Inter, sans-serif',
                color: '#939393',
                textAlign: 'center',
              }}
            >
              Reviewed {new Date(reviewedAt).toLocaleString()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

