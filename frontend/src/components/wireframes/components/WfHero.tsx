'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT, WF_RADIUS, WF_SPACING } from '@/lib/wireframe/design-tokens';

export function WfHero({ label, deviceType }: WfComponentProps) {
  const isMobile = deviceType === 'mobile';

  return (
    <div
      style={{
        width: '100%',
        minHeight: isMobile ? 200 : 280,
        backgroundColor: WF_COLORS.canvas,
        display: 'flex',
        flexDirection: isMobile ? 'column' : 'row',
        alignItems: 'center',
        gap: isMobile ? 20 : 48,
        padding: isMobile ? `${WF_SPACING.padding}px` : `${WF_SPACING.pagePadding}px ${WF_SPACING.pagePadding * 1.5}px`,
        boxSizing: 'border-box',
      }}
    >
      {/* Text content */}
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        textAlign: isMobile ? 'center' : 'left',
        alignItems: isMobile ? 'center' : 'flex-start',
      }}>
        {/* Heading */}
        <div style={{
          fontFamily: WF_FONT.family,
          fontSize: isMobile ? WF_FONT.sizeXl : WF_FONT.sizeHero,
          fontWeight: WF_FONT.weightHeavy,
          color: WF_COLORS.textDark,
          lineHeight: 1.2,
          maxWidth: 480,
        }}>
          {label}
        </div>

        {/* Subtitle lines */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{
            width: isMobile ? 200 : 320,
            height: 8,
            backgroundColor: WF_COLORS.placeholder,
            borderRadius: 4,
          }} />
          <div style={{
            width: isMobile ? 160 : 260,
            height: 8,
            backgroundColor: WF_COLORS.placeholder,
            borderRadius: 4,
          }} />
        </div>

        {/* CTA buttons */}
        <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '10px 28px',
            backgroundColor: WF_COLORS.buttonFill,
            borderRadius: WF_RADIUS + 2,
            fontFamily: WF_FONT.family,
            fontSize: WF_FONT.sizeSm,
            fontWeight: WF_FONT.weightMedium,
            color: WF_COLORS.buttonText,
          }}>
            Button
          </div>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '10px 28px',
            border: `1.5px solid ${WF_COLORS.buttonOutline}`,
            borderRadius: WF_RADIUS + 2,
            fontFamily: WF_FONT.family,
            fontSize: WF_FONT.sizeSm,
            fontWeight: WF_FONT.weightMedium,
            color: WF_COLORS.textDark,
            backgroundColor: 'transparent',
          }}>
            Text link
          </div>
        </div>
      </div>

      {/* Hero image placeholder */}
      {!isMobile && (
        <div style={{
          width: 280,
          height: 200,
          backgroundColor: WF_COLORS.placeholder,
          borderRadius: WF_RADIUS + 4,
          border: `1px solid ${WF_COLORS.border}`,
          position: 'relative',
          overflow: 'hidden',
          flexShrink: 0,
        }}>
          <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} preserveAspectRatio="none" viewBox="0 0 100 100">
            <line x1="0" y1="0" x2="100" y2="100" stroke={WF_COLORS.imageX} strokeWidth="0.4" />
            <line x1="100" y1="0" x2="0" y2="100" stroke={WF_COLORS.imageX} strokeWidth="0.4" />
          </svg>
          <div style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
              <rect x="2" y="2" width="20" height="20" rx="3" stroke={WF_COLORS.imageX} strokeWidth="1.5" fill="none" />
              <circle cx="8" cy="8" r="2" fill={WF_COLORS.imageX} />
              <path d="M2 16l5-5 4 4 3-3 8 8H2v-4Z" fill={WF_COLORS.imageX} opacity="0.4" />
            </svg>
          </div>
        </div>
      )}
    </div>
  );
}
