'use client';

import React, { useState } from 'react';
import { Maximize2, Monitor, Smartphone, Tablet } from 'lucide-react';
import type { WireframePage } from '@/types/wireframe';
import { WF_FONT } from '@/lib/wireframe/design-tokens';
import { WireframeRenderer } from './WireframeRenderer';
import { WireframePageNav } from './WireframePageNav';

interface WireframeGroupProps {
  pages: WireframePage[];
  /** When true, render full-size for expanded overlay */
  expanded?: boolean;
}

const DEVICE_BADGE_LABELS: Record<string, string> = {
  mobile: 'Mobile',
  tablet: 'Tablet',
  desktop: 'Desktop',
};

const DEVICE_BADGE_COLORS: Record<string, string> = {
  mobile: '#8b5cf6',
  tablet: '#0891b2',
  desktop: '#059669',
};

const DEVICE_ICONS: Record<string, React.ReactNode> = {
  mobile: <Smartphone size={14} />,
  tablet: <Tablet size={14} />,
  desktop: <Monitor size={14} />,
};

export function WireframeGroup({ pages, expanded = false }: WireframeGroupProps) {
  const [activePage, setActivePage] = useState(0);

  if (pages.length === 0) return null;

  const clampedActive = Math.min(activePage, pages.length - 1);
  const currentPage = pages[clampedActive];
  const deviceColor = DEVICE_BADGE_COLORS[currentPage.deviceType] ?? 'var(--stone)';

  // Expanded view — full-size wireframe with page navigation
  if (expanded) {
    return (
      <div style={{ fontFamily: WF_FONT.family }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <span style={{ fontSize: 17, fontWeight: 600, color: 'var(--ink)' }}>
            {currentPage.pageName}
          </span>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: deviceColor,
              backgroundColor: `${deviceColor}12`,
              borderRadius: 6,
              padding: '3px 10px',
              textTransform: 'uppercase',
              letterSpacing: '0.03em',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            {DEVICE_ICONS[currentPage.deviceType]}
            {DEVICE_BADGE_LABELS[currentPage.deviceType] || currentPage.deviceType}
          </span>
          {pages.length > 1 && (
            <span style={{ fontSize: 12, color: 'var(--stone)' }}>
              Page {clampedActive + 1} of {pages.length}
            </span>
          )}
        </div>

        <div style={{ overflowX: 'auto', padding: '8px 0' }}>
          <WireframeRenderer
            deviceType={currentPage.deviceType}
            components={currentPage.components}
            annotations={currentPage.annotations}
            layoutDescription={currentPage.layoutDescription}
            expanded
          />
        </div>

        {pages.length > 1 && (
          <WireframePageNav
            pages={pages}
            activePage={clampedActive}
            onPageChange={setActivePage}
          />
        )}
      </div>
    );
  }

  // Inline preview — compact thumbnail with info
  return (
    <div style={{ fontFamily: WF_FONT.family }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'stretch' }}>
        {/* Left: tiny scaled thumbnail of current page */}
        <div
          style={{
            width: 160,
            height: 120,
            flexShrink: 0,
            borderRadius: 8,
            border: '1px solid var(--whisper)',
            backgroundColor: '#fafafa',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <div
            style={{
              transform: 'scale(0.15)',
              transformOrigin: 'top left',
              pointerEvents: 'none',
              width: `${100 / 0.15}%`,
            }}
          >
            <WireframeRenderer
              deviceType={currentPage.deviceType}
              components={currentPage.components}
              noFrame
            />
          </div>
          <div
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              height: 40,
              background: 'linear-gradient(transparent, #fafafa)',
              pointerEvents: 'none',
            }}
          />
        </div>

        {/* Right: info */}
        <div style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 10,
          minWidth: 0,
        }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)' }}>
            {currentPage.pageName}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: deviceColor,
                backgroundColor: `${deviceColor}12`,
                borderRadius: 6,
                padding: '3px 10px',
                textTransform: 'uppercase',
                letterSpacing: '0.03em',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              {DEVICE_ICONS[currentPage.deviceType]}
              {DEVICE_BADGE_LABELS[currentPage.deviceType] || currentPage.deviceType}
            </div>
            {pages.length > 1 && (
              <span style={{ fontSize: 12, color: 'var(--stone)' }}>
                {pages.length} screens
              </span>
            )}
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            color: 'var(--stone)',
            opacity: 0.6,
            marginTop: 2,
          }}>
            <Maximize2 size={12} />
            Expand to view full wireframe
          </div>
        </div>
      </div>

      {/* Page thumbnails strip (if multi-page) */}
      {pages.length > 1 && (
        <div style={{ marginTop: 12 }}>
          <WireframePageNav
            pages={pages}
            activePage={clampedActive}
            onPageChange={setActivePage}
          />
        </div>
      )}
    </div>
  );
}
