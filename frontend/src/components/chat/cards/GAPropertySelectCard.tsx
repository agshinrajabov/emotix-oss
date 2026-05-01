'use client';

import { useState } from 'react';
import { BarChart3, ChevronRight } from 'lucide-react';
import type { GAPropertySelectCardData } from '@/types/chat';

interface GAPropertySelectCardProps {
  data: GAPropertySelectCardData;
  onSelectProperty: (propertyId: string) => void | Promise<void>;
}

export function GAPropertySelectCard({ data, onSelectProperty }: GAPropertySelectCardProps) {
  const [selecting, setSelecting] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const handleSelect = async (propertyId: string) => {
    setSelecting(propertyId);
    setError(null);
    try {
      await onSelectProperty(propertyId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to select property. Please try again.');
    } finally {
      setSelecting(null);
    }
  };

  return (
    <div style={cardStyle}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '12px 16px',
        borderBottom: '1px solid var(--whisper)',
      }}>
        <BarChart3 size={16} style={{ color: '#f59e0b' }} />
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
          Select a Property
        </span>
      </div>

      <div style={{ padding: '8px' }}>
        <p style={{ fontSize: 13, color: 'var(--stone)', padding: '4px 8px 8px', lineHeight: 1.5 }}>
          Your Google Analytics account has {data.properties.length} properties. Select one to view analytics:
        </p>
        {data.properties.map((prop) => (
          <button
            key={prop.propertyId}
            onClick={() => handleSelect(prop.propertyId)}
            disabled={selecting !== null}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
              padding: '10px 12px',
              borderRadius: 8,
              border: '1px solid var(--whisper)',
              backgroundColor: selecting === prop.propertyId ? 'rgba(97, 114, 243, 0.06)' : 'var(--paper)',
              cursor: selecting !== null ? 'default' : 'pointer',
              fontFamily: 'inherit',
              marginBottom: 4,
              transition: 'background-color 0.12s, border-color 0.12s',
            }}
            onMouseEnter={(e) => {
              if (!selecting) e.currentTarget.style.backgroundColor = 'rgba(97, 114, 243, 0.04)';
            }}
            onMouseLeave={(e) => {
              if (!selecting || selecting !== prop.propertyId) {
                e.currentTarget.style.backgroundColor = 'var(--paper)';
              }
            }}
          >
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
                {prop.propertyName}
              </div>
              <div style={{ fontSize: 11, color: 'var(--stone)', marginTop: 2 }}>
                {prop.propertyId}
              </div>
            </div>
            {selecting === prop.propertyId ? (
              <div style={{
                width: 14, height: 14,
                border: '2px solid var(--whisper)',
                borderTopColor: 'var(--accent)',
                borderRadius: '50%',
                animation: 'spin 0.8s linear infinite',
              }} />
            ) : (
              <ChevronRight size={14} style={{ color: 'var(--stone)' }} />
            )}
          </button>
        ))}
        {error && (
          <p style={{
            fontSize: 12,
            color: 'var(--error)',
            padding: '4px 8px 4px',
            lineHeight: 1.4,
          }}>
            {error}
          </p>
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
