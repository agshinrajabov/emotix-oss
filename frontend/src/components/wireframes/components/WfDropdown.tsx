'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT, WF_RADIUS } from '@/lib/wireframe/design-tokens';

export function WfDropdown({ label }: WfComponentProps) {
  return (
    <div style={{ width: '100%', fontFamily: WF_FONT.family }}>
      <span style={{
        fontSize: WF_FONT.sizeSm,
        fontWeight: WF_FONT.weightMedium,
        color: WF_COLORS.textDark,
        display: 'block',
        marginBottom: 6,
      }}>
        {label}
      </span>
      <div
        style={{
          width: '100%',
          height: 44,
          backgroundColor: WF_COLORS.fill,
          borderRadius: WF_RADIUS + 2,
          border: `1.5px solid ${WF_COLORS.inputBorder}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingLeft: 14,
          paddingRight: 14,
          boxSizing: 'border-box',
        }}
      >
        <span style={{
          fontSize: WF_FONT.sizeSm,
          color: WF_COLORS.textLight,
        }}>
          Select...
        </span>
        <svg width="12" height="8" viewBox="0 0 12 8" fill="none" style={{ flexShrink: 0 }}>
          <path d="M1 1.5L6 6.5L11 1.5" stroke={WF_COLORS.textMedium} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
}
