'use client';

import { BarChart3, Plug } from 'lucide-react';
import type { GAConnectPromptCardData } from '@/types/chat';

interface GAConnectCardProps {
  data: GAConnectPromptCardData;
  onConnect: () => void;
  loading?: boolean;
}

export function GAConnectCard({ data, onConnect, loading }: GAConnectCardProps) {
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
          Google Analytics
        </p>
        <p style={{ fontSize: 13, color: 'var(--stone)', marginBottom: 16, lineHeight: 1.5 }}>
          {loading
            ? 'Waiting for authorization...'
            : data.message || 'Connect your Google Analytics to view real traffic data.'}
        </p>
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <div style={spinnerStyle} />
            <span style={{ fontSize: 13, color: 'var(--stone)' }}>Completing authorization...</span>
          </div>
        ) : (
          <button onClick={onConnect} style={connectBtnStyle}>
            <Plug size={14} />
            Connect Google Analytics
          </button>
        )}
      </div>
    </div>
  );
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

const spinnerStyle: React.CSSProperties = {
  width: 16,
  height: 16,
  border: '2px solid var(--whisper)',
  borderTopColor: 'var(--accent)',
  borderRadius: '50%',
  animation: 'spin 0.8s linear infinite',
};
