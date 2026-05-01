'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT } from '@/lib/wireframe/design-tokens';

export function WfToggle({ label }: WfComponentProps) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        fontFamily: WF_FONT.family,
        padding: '8px 0',
      }}
    >
      <span style={{
        fontSize: WF_FONT.sizeMd,
        color: WF_COLORS.textDark,
        fontWeight: WF_FONT.weightNormal,
      }}>
        {label}
      </span>
      <div
        style={{
          width: 44,
          height: 24,
          borderRadius: 12,
          backgroundColor: WF_COLORS.border,
          position: 'relative',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: 20,
            height: 20,
            borderRadius: '50%',
            backgroundColor: WF_COLORS.fill,
            position: 'absolute',
            top: 2,
            left: 2,
            boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
          }}
        />
      </div>
    </div>
  );
}
