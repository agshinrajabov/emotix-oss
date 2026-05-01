'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT, WF_RADIUS } from '@/lib/wireframe/design-tokens';

export function WfSearchBar({ label }: WfComponentProps) {
  return (
    <div
      style={{
        width: '100%',
        height: 48,
        border: `1.5px solid ${WF_COLORS.inputBorder}`,
        borderRadius: WF_RADIUS + 4,
        backgroundColor: WF_COLORS.fill,
        display: 'flex',
        alignItems: 'center',
        paddingLeft: 16,
        paddingRight: 16,
        gap: 10,
        boxSizing: 'border-box',
      }}
    >
      {/* Search icon */}
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
        <circle cx="11" cy="11" r="7" stroke={WF_COLORS.textLight} strokeWidth="2" />
        <line x1="16.5" y1="16.5" x2="21" y2="21" stroke={WF_COLORS.textLight} strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span style={{
        fontFamily: WF_FONT.family,
        fontSize: WF_FONT.sizeMd,
        color: WF_COLORS.textLight,
        flex: 1,
      }}>
        {label || 'Search...'}
      </span>
    </div>
  );
}
