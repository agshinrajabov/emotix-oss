'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT, WF_RADIUS, WF_SPACING } from '@/lib/wireframe/design-tokens';

export function WfCard({ label }: WfComponentProps) {
  return (
    <div
      style={{
        width: '100%',
        backgroundColor: WF_COLORS.fill,
        border: `1px solid ${WF_COLORS.border}`,
        borderRadius: WF_RADIUS + 4,
        overflow: 'hidden',
      }}
    >
      {/* Image area */}
      <div
        style={{
          width: '100%',
          height: 140,
          backgroundColor: WF_COLORS.placeholder,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} preserveAspectRatio="none" viewBox="0 0 100 100">
          <line x1="0" y1="0" x2="100" y2="100" stroke={WF_COLORS.imageX} strokeWidth="0.4" />
          <line x1="100" y1="0" x2="0" y2="100" stroke={WF_COLORS.imageX} strokeWidth="0.4" />
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <rect x="2" y="2" width="20" height="20" rx="3" stroke={WF_COLORS.imageX} strokeWidth="1.5" fill="none" />
            <circle cx="8" cy="8" r="2" fill={WF_COLORS.imageX} />
            <path d="M2 16l5-5 4 4 3-3 8 8H2v-4Z" fill={WF_COLORS.imageX} opacity="0.4" />
          </svg>
        </div>
      </div>

      {/* Content */}
      <div style={{ padding: WF_SPACING.componentPadding + 4 }}>
        <div style={{
          fontFamily: WF_FONT.family,
          fontSize: WF_FONT.sizeMd,
          fontWeight: WF_FONT.weightBold,
          color: WF_COLORS.textDark,
          marginBottom: 8,
        }}>
          {label}
        </div>
        {/* Description lines */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ width: '90%', height: 6, backgroundColor: WF_COLORS.placeholder, borderRadius: 3 }} />
          <div style={{ width: '70%', height: 6, backgroundColor: WF_COLORS.placeholder, borderRadius: 3 }} />
        </div>
      </div>
    </div>
  );
}
