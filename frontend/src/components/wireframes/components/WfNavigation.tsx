'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS, WF_FONT } from '@/lib/wireframe/design-tokens';

function parseNavItems(label: string, fallbackItems: string[]): string[] {
  const parenMatch = label.match(/\(([^)]+)\)/);
  if (parenMatch) {
    const items = parenMatch[1].split(/[,;|]/).map((s) => s.trim()).filter(Boolean);
    if (items.length >= 2) return items;
  }
  if (label.includes(',')) {
    const items = label.split(',').map((s) => s.trim()).filter(Boolean);
    if (items.length >= 2) return items;
  }
  if (label.includes('/')) {
    const items = label.split('/').map((s) => s.trim()).filter(Boolean);
    if (items.length >= 2) return items;
  }
  return fallbackItems;
}

const NAV_ICONS: Record<string, string> = {
  home: 'M12 3L2 12h3v8h5v-5h4v5h5v-8h3L12 3Z',
  search: 'M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 5L20.49 19l-4.99-5ZM9.5 14A4.5 4.5 0 1 1 14 9.5 4.49 4.49 0 0 1 9.5 14Z',
  chat: 'M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2Z',
  profile: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4Zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4Z',
  workouts: 'M6 4v16h3V4H6ZM12 2v18h3V2h-3Zm6 5v8h3V7h-3Z',
  progress: 'M3 18l4-8 4 6 4-10 6 12',
  settings: 'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  notifications: 'M12 2a6 6 0 0 0-6 6v4l-2 2v1h16v-1l-2-2V8a6 6 0 0 0-6-6Zm0 18a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2Z',
  cart: 'M7 18c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2Zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2ZM7.16 14.26l.04-.12.9-1.64h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49A1 1 0 0 0 20 4H5.21l-.94-2H1v2h2l3.6 7.59-1.35 2.44C4.52 15.37 5.48 17 7 17h12v-2H7.42a.25.25 0 0 1-.26-.24v-.5Z',
};

function getNavIconPath(itemLabel: string): string {
  const lower = itemLabel.toLowerCase();
  for (const [key, path] of Object.entries(NAV_ICONS)) {
    if (lower.includes(key)) return path;
  }
  return '';
}

export function WfNavigation({ label, deviceType }: WfComponentProps) {
  const isMobile = deviceType === 'mobile';

  if (isMobile) {
    const items = parseNavItems(label, ['Home', 'Search', 'Chat', 'Profile']);
    return (
      <div
        style={{
          width: '100%',
          height: 64,
          backgroundColor: WF_COLORS.fill,
          borderTop: `1px solid ${WF_COLORS.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-around',
          fontFamily: WF_FONT.family,
          padding: '6px 0',
          boxSizing: 'border-box',
        }}
      >
        {items.map((item, i) => {
          const iconPath = getNavIconPath(item);
          const isActive = i === 0;
          return (
            <div key={i} style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
              flex: 1,
            }}>
              {iconPath ? (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path d={iconPath} fill={isActive ? WF_COLORS.textDark : WF_COLORS.textLight} />
                </svg>
              ) : (
                <div style={{
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  backgroundColor: isActive ? WF_COLORS.textDark : WF_COLORS.placeholder,
                  border: isActive ? 'none' : `1px solid ${WF_COLORS.border}`,
                }} />
              )}
              <span style={{
                fontSize: WF_FONT.sizeXs,
                color: isActive ? WF_COLORS.textDark : WF_COLORS.textLight,
                fontWeight: isActive ? WF_FONT.weightMedium : WF_FONT.weightNormal,
                textAlign: 'center',
                lineHeight: 1,
              }}>
                {item}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  // Desktop / tablet: horizontal top bar
  const items = parseNavItems(label, ['Home', 'Features', 'Pricing', 'About', 'Contact']);
  return (
    <div
      style={{
        width: '100%',
        height: 56,
        backgroundColor: WF_COLORS.fill,
        borderBottom: `1px solid ${WF_COLORS.border}`,
        display: 'flex',
        alignItems: 'center',
        padding: '0 32px',
        gap: 24,
        fontFamily: WF_FONT.family,
        boxSizing: 'border-box',
      }}
    >
      {/* Logo placeholder */}
      <div style={{
        fontFamily: WF_FONT.family,
        fontSize: WF_FONT.sizeLg,
        fontWeight: WF_FONT.weightHeavy,
        color: WF_COLORS.textDark,
        marginRight: 16,
      }}>
        Logo
      </div>
      <div style={{ display: 'flex', gap: 24, flex: 1 }}>
        {items.map((item, i) => (
          <span key={i} style={{
            fontSize: WF_FONT.sizeSm,
            color: i === 0 ? WF_COLORS.textDark : WF_COLORS.textMedium,
            fontWeight: i === 0 ? WF_FONT.weightMedium : WF_FONT.weightNormal,
          }}>
            {item}
          </span>
        ))}
      </div>
      {/* CTA buttons */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <div style={{
          padding: '7px 16px',
          border: `1.5px solid ${WF_COLORS.border}`,
          borderRadius: 6,
          fontSize: WF_FONT.sizeSm,
          color: WF_COLORS.textDark,
          fontWeight: WF_FONT.weightMedium,
        }}>
          Log In
        </div>
        <div style={{
          padding: '7px 16px',
          backgroundColor: WF_COLORS.buttonFill,
          borderRadius: 6,
          fontSize: WF_FONT.sizeSm,
          color: WF_COLORS.buttonText,
          fontWeight: WF_FONT.weightMedium,
        }}>
          Sign Up
        </div>
      </div>
    </div>
  );
}
