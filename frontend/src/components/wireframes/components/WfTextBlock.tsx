'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT } from '@/lib/wireframe/design-tokens';

export function WfTextBlock({ label }: WfComponentProps) {
  return (
    <div style={{ width: '100%' }}>
      {/* Section heading */}
      <div style={{
        fontFamily: WF_FONT.family,
        fontSize: WF_FONT.sizeLg,
        fontWeight: WF_FONT.weightBold,
        color: WF_COLORS.textDark,
        marginBottom: 12,
      }}>
        {label}
      </div>
      {/* Text placeholder lines */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ width: '100%', height: 7, backgroundColor: WF_COLORS.placeholder, borderRadius: 3 }} />
        <div style={{ width: '95%', height: 7, backgroundColor: WF_COLORS.placeholder, borderRadius: 3 }} />
        <div style={{ width: '88%', height: 7, backgroundColor: WF_COLORS.placeholder, borderRadius: 3 }} />
        <div style={{ width: '60%', height: 7, backgroundColor: WF_COLORS.placeholder, borderRadius: 3 }} />
      </div>
    </div>
  );
}
