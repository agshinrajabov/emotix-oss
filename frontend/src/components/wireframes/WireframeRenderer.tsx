'use client';

import React from 'react';
import type { WireframeComponentData } from '@/types/wireframe';
import { WF_COLORS, WF_SPACING, WF_FONT, getDeviceDimensions } from '@/lib/wireframe/design-tokens';
import type { DeviceType } from '@/lib/wireframe/design-tokens';
import { computeLayout } from '@/lib/wireframe/layout-engine';
import { WIREFRAME_COMPONENT_MAP } from './components';
import { DeviceFrame } from './DeviceFrame';

interface WireframeRendererProps {
  deviceType: DeviceType;
  components: WireframeComponentData[];
  annotations?: string[];
  layoutDescription?: string;
  /** Scale factor for thumbnail previews */
  scale?: number;
  /** Hide device frame (for thumbnails) */
  noFrame?: boolean;
  /** Expanded mode — fills available width, no device frame */
  expanded?: boolean;
}

export function WireframeRenderer({
  deviceType,
  components,
  annotations,
  layoutDescription,
  scale = 1,
  noFrame = false,
  expanded = false,
}: WireframeRendererProps) {
  const { width, height } = getDeviceDimensions(deviceType);
  const layout = computeLayout(components, deviceType, layoutDescription);

  const renderComponent = (comp: WireframeComponentData, idx: number) => {
    const Component = WIREFRAME_COMPONENT_MAP[comp.type] || WIREFRAME_COMPONENT_MAP.generic;
    return (
      <div key={idx} style={{ width: '100%' }}>
        <Component label={comp.label} deviceType={deviceType} />
      </div>
    );
  };

  const renderContentZone = () => {
    const items = layout.zones.content;
    if (items.length === 0) return null;

    if (layout.contentLayout === 'two-column') {
      const mid = Math.ceil(items.length / 2);
      const left = items.slice(0, mid);
      const right = items.slice(mid);
      return (
        <div style={{ display: 'flex', gap: WF_SPACING.gap * 1.5, padding: `0 ${WF_SPACING.padding}px` }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: WF_SPACING.sectionGap }}>
            {left.map((c, i) => renderComponent(c, i))}
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: WF_SPACING.sectionGap }}>
            {right.map((c, i) => renderComponent(c, mid + i))}
          </div>
        </div>
      );
    }

    if (layout.contentLayout === 'sidebar-left' || layout.contentLayout === 'sidebar-right') {
      const sidebar = items.slice(0, 1);
      const main = items.slice(1);
      const sidebarEl = (
        <div style={{ width: '28%', display: 'flex', flexDirection: 'column', gap: WF_SPACING.sectionGap }}>
          {sidebar.map((c, i) => renderComponent(c, i))}
        </div>
      );
      const mainEl = (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: WF_SPACING.sectionGap }}>
          {main.map((c, i) => renderComponent(c, i + 1))}
        </div>
      );
      return (
        <div style={{ display: 'flex', gap: WF_SPACING.gap * 1.5, padding: `0 ${WF_SPACING.padding}px` }}>
          {layout.contentLayout === 'sidebar-left' ? <>{sidebarEl}{mainEl}</> : <>{mainEl}{sidebarEl}</>}
        </div>
      );
    }

    // single-column (default)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: WF_SPACING.sectionGap, padding: `0 ${WF_SPACING.padding}px` }}>
        {items.map((c, i) => renderComponent(c, i))}
      </div>
    );
  };

  const hasAnnotations = annotations && annotations.length > 0;

  const canvas = (
    <div
      data-wireframe-canvas
      style={{
        width: expanded ? '100%' : width,
        minHeight: expanded ? 400 : height,
        maxWidth: expanded ? width : '100%',
        backgroundColor: WF_COLORS.bg,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: WF_FONT.family,
        position: 'relative',
        border: expanded ? `1px solid ${WF_COLORS.border}` : 'none',
        borderRadius: expanded ? 8 : 0,
      }}
    >
      {/* Header zone */}
      {layout.zones.header.length > 0 && (
        <div style={{ flexShrink: 0 }}>
          {layout.zones.header.map((c, i) => renderComponent(c, i))}
        </div>
      )}

      {/* Top navigation zone */}
      {layout.zones['navigation-top'].length > 0 && (
        <div style={{ flexShrink: 0 }}>
          {layout.zones['navigation-top'].map((c, i) => renderComponent(c, i))}
        </div>
      )}

      {/* Content zone */}
      <div style={{
        flex: 1,
        paddingTop: WF_SPACING.gap * 1.5,
        paddingBottom: WF_SPACING.gap * 1.5,
      }}>
        {renderContentZone()}
        {components.length === 0 && (
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            height: '100%', minHeight: 200,
            color: WF_COLORS.textLight, fontSize: WF_FONT.sizeMd, fontStyle: 'italic',
          }}>
            No components specified
          </div>
        )}
      </div>

      {/* Bottom navigation zone */}
      {layout.zones['navigation-bottom'].length > 0 && (
        <div style={{ flexShrink: 0, marginTop: 'auto' }}>
          {layout.zones['navigation-bottom'].map((c, i) => renderComponent(c, i))}
        </div>
      )}
    </div>
  );

  return (
    <div style={{
      transform: scale !== 1 ? `scale(${scale})` : undefined,
      transformOrigin: 'top left',
    }}>
      {/* Device frame + canvas */}
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        width: expanded ? '100%' : undefined,
      }}>
        {noFrame || expanded ? canvas : <DeviceFrame deviceType={deviceType}>{canvas}</DeviceFrame>}
      </div>

      {/* Annotation legend */}
      {hasAnnotations && (
        <div style={{
          marginTop: 16,
          padding: '12px 16px',
          backgroundColor: '#F8F8F8',
          borderRadius: 6,
          border: `1px solid ${WF_COLORS.borderLight}`,
        }}>
          <div style={{
            fontSize: WF_FONT.sizeSm, fontWeight: WF_FONT.weightBold,
            color: WF_COLORS.textMedium, marginBottom: 8,
            textTransform: 'uppercase', letterSpacing: '0.05em',
            fontFamily: WF_FONT.family,
          }}>
            Annotations
          </div>
          {annotations!.map((annotation, idx) => (
            <div key={idx} style={{
              display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 4,
              fontFamily: WF_FONT.family,
            }}>
              <span style={{
                fontSize: WF_FONT.sizeSm, fontWeight: WF_FONT.weightBold,
                color: WF_COLORS.textMedium, minWidth: 20, flexShrink: 0,
              }}>
                {idx + 1}.
              </span>
              <span style={{ fontSize: WF_FONT.sizeMd, color: WF_COLORS.textDark, lineHeight: 1.5 }}>
                {annotation}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
