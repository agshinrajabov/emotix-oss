'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT, WF_RADIUS } from '@/lib/wireframe/design-tokens';

export function WfModal({ label }: WfComponentProps) {
  return (
    <div
      style={{
        width: '85%',
        margin: '0 auto',
        backgroundColor: WF_COLORS.fill,
        borderRadius: WF_RADIUS + 8,
        border: `1px solid ${WF_COLORS.border}`,
        boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        fontFamily: WF_FONT.family,
      }}
    >
      {/* Title bar */}
      <div style={{
        padding: '16px 20px',
        borderBottom: `1px solid ${WF_COLORS.borderLight}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <span style={{
          fontSize: WF_FONT.sizeLg,
          fontWeight: WF_FONT.weightBold,
          color: WF_COLORS.textDark,
        }}>
          {label}
        </span>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path d="M1 1L13 13M13 1L1 13" stroke={WF_COLORS.textLight} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>

      {/* Content area */}
      <div style={{ padding: '20px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ width: '100%', height: 7, backgroundColor: WF_COLORS.placeholder, borderRadius: 3 }} />
          <div style={{ width: '80%', height: 7, backgroundColor: WF_COLORS.placeholder, borderRadius: 3 }} />
        </div>
      </div>

      {/* Action buttons */}
      <div style={{
        padding: '16px 20px',
        borderTop: `1px solid ${WF_COLORS.borderLight}`,
        display: 'flex',
        justifyContent: 'flex-end',
        gap: 10,
      }}>
        <div style={{
          padding: '8px 20px',
          borderRadius: WF_RADIUS + 2,
          border: `1.5px solid ${WF_COLORS.border}`,
          backgroundColor: WF_COLORS.fill,
          fontSize: WF_FONT.sizeSm,
          fontWeight: WF_FONT.weightMedium,
          color: WF_COLORS.textMedium,
        }}>
          Cancel
        </div>
        <div style={{
          padding: '8px 20px',
          borderRadius: WF_RADIUS + 2,
          backgroundColor: WF_COLORS.buttonFill,
          fontSize: WF_FONT.sizeSm,
          fontWeight: WF_FONT.weightMedium,
          color: WF_COLORS.buttonText,
        }}>
          Confirm
        </div>
      </div>
    </div>
  );
}
