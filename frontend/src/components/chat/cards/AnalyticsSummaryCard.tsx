'use client';

import { BarChart3, TrendingUp, Globe, ExternalLink, Plug } from 'lucide-react';
import type { AnalyticsSummaryCardData } from '@/types/chat';

interface AnalyticsSummaryCardProps {
  data: AnalyticsSummaryCardData;
  onConnectClick?: () => void;
}

export function AnalyticsSummaryCard({ data, onConnectClick }: AnalyticsSummaryCardProps) {
  if (!data.connected) {
    return (
      <div style={cardStyle}>
        <div style={{ textAlign: 'center', padding: '24px 16px' }}>
          <div style={{
            width: 40, height: 40, borderRadius: 10,
            backgroundColor: 'rgba(245, 158, 11, 0.1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 12px',
          }}>
            <BarChart3 size={20} style={{ color: '#f59e0b' }} />
          </div>
          <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>
            Google Analytics not connected
          </p>
          <p style={{ fontSize: 13, color: 'var(--stone)', marginBottom: 16, lineHeight: 1.5 }}>
            {data.message || 'Connect your Google Analytics account to view real traffic data.'}
          </p>
          {onConnectClick && (
            <button onClick={onConnectClick} style={connectBtnStyle}>
              <Plug size={14} />
              Connect Google Analytics
            </button>
          )}
        </div>
      </div>
    );
  }

  if (data.connected && !data.summary) {
    return (
      <div style={cardStyle}>
        <div style={{ textAlign: 'center', padding: '24px 16px' }}>
          <p style={{ fontSize: 13, color: 'var(--stone)' }}>
            {data.message || 'No analytics data available.'}
          </p>
        </div>
      </div>
    );
  }

  const { summary } = data;
  if (!summary) return null;

  return (
    <div style={cardStyle}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '12px 16px',
        borderBottom: '1px solid var(--whisper)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <BarChart3 size={16} style={{ color: '#f59e0b' }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
            Google Analytics
          </span>
          {data.propertyName && (
            <span style={{ fontSize: 11, color: 'var(--stone)' }}>
              · {data.propertyName}
            </span>
          )}
        </div>
        <span style={{
          fontSize: 11, color: 'var(--stone)',
          padding: '2px 8px', borderRadius: 6,
          backgroundColor: 'rgba(0,0,0,0.04)',
        }}>
          Last {data.dateRange || '30d'}
        </span>
      </div>

      {/* Metrics Grid */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
        gap: 1, backgroundColor: 'var(--whisper)',
        borderBottom: '1px solid var(--whisper)',
      }}>
        <MetricCell label="Sessions" value={formatNum(summary.sessions)} />
        <MetricCell label="Users" value={formatNum(summary.users)} />
        <MetricCell label="Bounce Rate" value={`${summary.bounceRate.toFixed(1)}%`} />
        <MetricCell label="Avg Duration" value={formatDuration(summary.avgSessionDuration)} />
      </div>

      {/* Top Pages */}
      {summary.topPages.length > 0 && (
        <div style={{ padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <TrendingUp size={12} style={{ color: 'var(--stone)' }} />
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              Top Pages
            </span>
          </div>
          {summary.topPages.map((page, i) => (
            <div key={i} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '4px 0',
              borderBottom: i < summary.topPages.length - 1 ? '1px solid rgba(0,0,0,0.04)' : 'none',
            }}>
              <span style={{ fontSize: 12, color: 'var(--ink)', fontFamily: 'monospace' }}>
                {page.path}
              </span>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}>
                {formatNum(page.views)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Top Sources */}
      {summary.topSources.length > 0 && (
        <div style={{ padding: '0 16px 12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <ExternalLink size={12} style={{ color: 'var(--stone)' }} />
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              Top Sources
            </span>
          </div>
          {summary.topSources.map((src, i) => (
            <div key={i} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '4px 0',
              borderBottom: i < summary.topSources.length - 1 ? '1px solid rgba(0,0,0,0.04)' : 'none',
            }}>
              <span style={{ fontSize: 12, color: 'var(--ink)' }}>
                {src.source} / {src.medium}
              </span>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}>
                {formatNum(src.sessions)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Top Countries */}
      {summary.topCountries.length > 0 && (
        <div style={{ padding: '0 16px 12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <Globe size={12} style={{ color: 'var(--stone)' }} />
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              Top Countries
            </span>
          </div>
          {summary.topCountries.map((c, i) => (
            <div key={i} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '4px 0',
              borderBottom: i < summary.topCountries.length - 1 ? '1px solid rgba(0,0,0,0.04)' : 'none',
            }}>
              <span style={{ fontSize: 12, color: 'var(--ink)' }}>{c.country}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}>
                {formatNum(c.users)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Footer */}
      <div style={{
        padding: '8px 16px',
        borderTop: '1px solid var(--whisper)',
        display: 'flex', alignItems: 'center', gap: 6,
      }}>
        <div style={{
          width: 6, height: 6, borderRadius: '50%',
          backgroundColor: '#10b981',
        }} />
        <span style={{ fontSize: 10, color: 'var(--stone)' }}>
          Data source: Google Analytics
        </span>
      </div>
    </div>
  );
}

function MetricCell({ label, value }: { label: string; value: string }) {
  return (
    <div style={{
      backgroundColor: 'var(--paper)',
      padding: '10px 12px',
      textAlign: 'center',
    }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)', lineHeight: 1.2 }}>
        {value}
      </div>
      <div style={{ fontSize: 10, color: 'var(--stone)', marginTop: 2, textTransform: 'uppercase', letterSpacing: '0.02em' }}>
        {label}
      </div>
    </div>
  );
}

function formatNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toString();
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}m ${s}s`;
}

const cardStyle: React.CSSProperties = {
  border: '1px solid var(--whisper)',
  borderRadius: 12,
  backgroundColor: 'var(--paper)',
  overflow: 'hidden',
  maxWidth: 560,
  boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
};

const connectBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  padding: '9px 18px',
  borderRadius: 10,
  border: 'none',
  backgroundColor: 'var(--accent)',
  color: '#ffffff',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: 'inherit',
};
