'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT } from '@/lib/wireframe/design-tokens';

export function WfAvatar({ label }: WfComponentProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        fontFamily: WF_FONT.family,
      }}
    >
      <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
        <circle cx="24" cy="24" r="24" fill={WF_COLORS.placeholder} />
        <circle cx="24" cy="18" r="7" fill={WF_COLORS.border} />
        <path d="M8 42C8 34 15 28 24 28C33 28 40 34 40 42" fill={WF_COLORS.border} />
      </svg>
      <span style={{
        fontSize: WF_FONT.sizeSm,
        color: WF_COLORS.textMedium,
        fontWeight: WF_FONT.weightMedium,
      }}>
        {label}
      </span>
    </div>
  );
}
