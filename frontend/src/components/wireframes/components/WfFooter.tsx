'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT } from '@/lib/wireframe/design-tokens';

export function WfFooter({ label, deviceType }: WfComponentProps) {
  const isMobile = deviceType === 'mobile';

  return (
    <div
      style={{
        width: '100%',
        backgroundColor: WF_COLORS.canvas,
        borderTop: `1px solid ${WF_COLORS.border}`,
        padding: isMobile ? '20px 16px' : '32px',
        fontFamily: WF_FONT.family,
        boxSizing: 'border-box',
      }}
    >
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: isMobile ? 'flex-start' : 'center',
        flexDirection: isMobile ? 'column' : 'row',
        gap: isMobile ? 16 : 0,
      }}>
        {/* Logo + label */}
        <div style={{
          fontSize: WF_FONT.sizeMd,
          fontWeight: WF_FONT.weightBold,
          color: WF_COLORS.textDark,
        }}>
          {label}
        </div>

        {/* Links */}
        <div style={{ display: 'flex', gap: isMobile ? 16 : 24, flexWrap: 'wrap' }}>
          {['Home', 'About', 'Contact'].map((text) => (
            <span key={text} style={{
              fontSize: WF_FONT.sizeSm,
              color: WF_COLORS.textMedium,
              fontWeight: WF_FONT.weightNormal,
            }}>
              {text}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
