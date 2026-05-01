'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT } from '@/lib/wireframe/design-tokens';

function shortenLabel(label: string): string {
  const cleaned = label
    .replace(/\s*with\s+.*/i, '')
    .replace(/\s*\(.*\)/i, '')
    .replace(/\s*[-–—].*/, '')
    .trim();
  if (cleaned.length > 28) return cleaned.slice(0, 26) + '...';
  return cleaned || label.slice(0, 26);
}

export function WfHeader({ label, deviceType }: WfComponentProps) {
  const isMobile = deviceType === 'mobile';
  const displayLabel = shortenLabel(label);

  return (
    <div
      style={{
        width: '100%',
        height: isMobile ? 56 : 64,
        backgroundColor: WF_COLORS.bg,
        borderBottom: `1px solid ${WF_COLORS.border}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: isMobile ? '0 16px' : '0 32px',
        fontFamily: WF_FONT.family,
        boxSizing: 'border-box',
      }}
    >
      {isMobile ? (
        <>
          {/* Hamburger */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: 20 }}>
            <div style={{ width: 18, height: 2, backgroundColor: WF_COLORS.textDark, borderRadius: 1 }} />
            <div style={{ width: 18, height: 2, backgroundColor: WF_COLORS.textDark, borderRadius: 1 }} />
            <div style={{ width: 14, height: 2, backgroundColor: WF_COLORS.textDark, borderRadius: 1 }} />
          </div>

          {/* Title */}
          <span style={{
            fontSize: WF_FONT.sizeMd,
            fontWeight: WF_FONT.weightBold,
            color: WF_COLORS.textDark,
          }}>
            {displayLabel}
          </span>

          {/* Avatar */}
          <div style={{
            width: 28,
            height: 28,
            borderRadius: '50%',
            backgroundColor: WF_COLORS.placeholder,
            border: `1px solid ${WF_COLORS.border}`,
          }} />
        </>
      ) : (
        <>
          {/* Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
            <div style={{
              width: 32,
              height: 32,
              borderRadius: 6,
              backgroundColor: WF_COLORS.textDark,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <div style={{ width: 16, height: 3, backgroundColor: WF_COLORS.bg, borderRadius: 1 }} />
            </div>
            <span style={{
              fontSize: WF_FONT.sizeLg,
              fontWeight: WF_FONT.weightBold,
              color: WF_COLORS.textDark,
            }}>
              {displayLabel}
            </span>
          </div>

          {/* Nav links + CTA */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
            {['Home', 'About', 'Contact'].map((item, i) => (
              <span key={i} style={{
                fontSize: WF_FONT.sizeSm,
                color: i === 0 ? WF_COLORS.textDark : WF_COLORS.textMedium,
                fontWeight: i === 0 ? WF_FONT.weightMedium : WF_FONT.weightNormal,
              }}>
                {item}
              </span>
            ))}
            <div style={{
              padding: '8px 20px',
              backgroundColor: WF_COLORS.buttonFill,
              borderRadius: WF_RADIUS_SM,
              fontSize: WF_FONT.sizeSm,
              fontWeight: WF_FONT.weightMedium,
              color: WF_COLORS.buttonText,
            }}>
              Sign Up
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const WF_RADIUS_SM = 6;
