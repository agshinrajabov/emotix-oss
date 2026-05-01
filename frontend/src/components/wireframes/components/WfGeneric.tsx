'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT, WF_RADIUS } from '@/lib/wireframe/design-tokens';

export function WfGeneric({ label }: WfComponentProps) {
  return (
    <div
      style={{
        width: '100%',
        minHeight: 64,
        backgroundColor: WF_COLORS.canvas,
        borderRadius: WF_RADIUS + 2,
        border: `1.5px dashed ${WF_COLORS.border}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: WF_FONT.family,
        fontSize: WF_FONT.sizeMd,
        fontWeight: WF_FONT.weightNormal,
        color: WF_COLORS.textMedium,
        padding: '12px 16px',
        textAlign: 'center',
      }}
    >
      {label}
    </div>
  );
}
