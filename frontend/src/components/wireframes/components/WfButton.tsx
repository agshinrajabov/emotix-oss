'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT, WF_RADIUS } from '@/lib/wireframe/design-tokens';

export function WfButton({ label, deviceType }: WfComponentProps) {
  const isMobile = deviceType === 'mobile';

  return (
    <div style={{ display: 'flex', justifyContent: isMobile ? 'stretch' : 'flex-start' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: isMobile ? '100%' : undefined,
          minWidth: isMobile ? undefined : 120,
          height: 44,
          paddingLeft: 24,
          paddingRight: 24,
          backgroundColor: WF_COLORS.buttonFill,
          borderRadius: WF_RADIUS + 2,
          fontFamily: WF_FONT.family,
          fontSize: WF_FONT.sizeMd,
          fontWeight: WF_FONT.weightMedium,
          color: WF_COLORS.buttonText,
          cursor: 'default',
          boxSizing: 'border-box',
        }}
      >
        {label}
      </div>
    </div>
  );
}
