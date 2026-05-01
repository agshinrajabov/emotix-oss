'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT, WF_RADIUS } from '@/lib/wireframe/design-tokens';

export function WfImagePlaceholder({ label }: WfComponentProps) {
  return (
    <div
      style={{
        width: '100%',
        aspectRatio: '16 / 9',
        backgroundColor: WF_COLORS.placeholder,
        borderRadius: WF_RADIUS + 2,
        border: `1px solid ${WF_COLORS.border}`,
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Diagonal X lines — industry standard wireframe placeholder */}
      <svg
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
        preserveAspectRatio="none"
        viewBox="0 0 100 100"
      >
        <line x1="0" y1="0" x2="100" y2="100" stroke={WF_COLORS.imageX} strokeWidth="0.4" />
        <line x1="100" y1="0" x2="0" y2="100" stroke={WF_COLORS.imageX} strokeWidth="0.4" />
      </svg>

      {/* Image icon */}
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" style={{ position: 'relative', zIndex: 1 }}>
        <rect x="2" y="2" width="20" height="20" rx="3" stroke={WF_COLORS.imageX} strokeWidth="1.5" fill="none" />
        <circle cx="8" cy="8" r="2" fill={WF_COLORS.imageX} />
        <path d="M2 16l5-5 4 4 3-3 8 8H2v-4Z" fill={WF_COLORS.imageX} opacity="0.4" />
      </svg>

      {/* Label */}
      {label && label.toLowerCase() !== 'image' && (
        <div
          style={{
            position: 'absolute',
            bottom: 10,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontFamily: WF_FONT.family,
            fontSize: WF_FONT.sizeSm,
            fontWeight: WF_FONT.weightNormal,
            color: WF_COLORS.textLight,
          }}
        >
          {label}
        </div>
      )}
    </div>
  );
}
