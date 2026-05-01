'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT, WF_RADIUS } from '@/lib/wireframe/design-tokens';

export function WfFormInput({ label }: WfComponentProps) {
  return (
    <div style={{ width: '100%' }}>
      <div
        style={{
          fontFamily: WF_FONT.family,
          fontSize: WF_FONT.sizeSm,
          fontWeight: WF_FONT.weightMedium,
          color: WF_COLORS.textDark,
          marginBottom: 6,
        }}
      >
        {label}
      </div>
      <div
        style={{
          width: '100%',
          height: 44,
          border: `1.5px solid ${WF_COLORS.inputBorder}`,
          borderRadius: WF_RADIUS + 2,
          backgroundColor: WF_COLORS.fill,
          display: 'flex',
          alignItems: 'center',
          paddingLeft: 14,
          fontFamily: WF_FONT.family,
          fontSize: WF_FONT.sizeSm,
          fontWeight: WF_FONT.weightNormal,
          color: WF_COLORS.textLight,
          boxSizing: 'border-box',
        }}
      >
        Input field
      </div>
    </div>
  );
}
