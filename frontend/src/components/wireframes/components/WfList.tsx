'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT } from '@/lib/wireframe/design-tokens';

export function WfList({ label }: WfComponentProps) {
  const items = [1, 2, 3];

  return (
    <div style={{ width: '100%' }}>
      {/* List title */}
      <div style={{
        fontFamily: WF_FONT.family,
        fontSize: WF_FONT.sizeMd,
        fontWeight: WF_FONT.weightBold,
        color: WF_COLORS.textDark,
        marginBottom: 12,
      }}>
        {label}
      </div>

      {/* List items */}
      {items.map((_, idx) => (
        <div
          key={idx}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            padding: '14px 0',
            borderBottom: idx < items.length - 1 ? `1px solid ${WF_COLORS.borderLight}` : 'none',
          }}
        >
          {/* Avatar/icon placeholder */}
          <div style={{
            width: 40,
            height: 40,
            borderRadius: 8,
            backgroundColor: WF_COLORS.placeholder,
            border: `1px solid ${WF_COLORS.border}`,
            flexShrink: 0,
          }} />
          {/* Text lines */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ width: '60%', height: 7, backgroundColor: WF_COLORS.placeholder, borderRadius: 3 }} />
            <div style={{ width: '40%', height: 6, backgroundColor: WF_COLORS.placeholder, borderRadius: 3 }} />
          </div>
          {/* Chevron */}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
            <path d="M9 6l6 6-6 6" stroke={WF_COLORS.textLight} strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
      ))}
    </div>
  );
}
