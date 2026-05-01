'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT } from '@/lib/wireframe/design-tokens';

export function WfTabBar({ label }: WfComponentProps) {
  const tabs = [label || 'Tab 1', 'Tab 2', 'Tab 3'];

  return (
    <div
      style={{
        width: '100%',
        height: 48,
        backgroundColor: WF_COLORS.fill,
        borderBottom: `1px solid ${WF_COLORS.border}`,
        display: 'flex',
        alignItems: 'stretch',
        fontFamily: WF_FONT.family,
      }}
    >
      {tabs.map((tab, i) => (
        <div
          key={tab}
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: WF_FONT.sizeSm,
            fontWeight: i === 0 ? WF_FONT.weightMedium : WF_FONT.weightNormal,
            color: i === 0 ? WF_COLORS.textDark : WF_COLORS.textLight,
            borderBottom: i === 0
              ? `2px solid ${WF_COLORS.textDark}`
              : `2px solid transparent`,
          }}
        >
          {tab}
        </div>
      ))}
    </div>
  );
}
