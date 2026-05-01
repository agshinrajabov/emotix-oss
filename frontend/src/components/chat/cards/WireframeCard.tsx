'use client';

import React from 'react';
import { Maximize2, Monitor, Smartphone, Tablet } from 'lucide-react';
import { ResultCardShell } from './ResultCardShell';
import type { WireframeCardData } from '@/types/chat';
import { WireframeRenderer } from '@/components/wireframes/WireframeRenderer';
import { normalizeComponents } from '@/lib/wireframe/normalize';
import type { DeviceType } from '@/lib/wireframe/design-tokens';

interface WireframeCardProps {
  messageId: string;
  sessionId: string;
  data: WireframeCardData & { agentName: string; agentRole: string };
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

function WireframeCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: WireframeCardProps) {
  const normalizedComponents = normalizeComponents(data.components);
  const annotations = Array.isArray(data.annotations) ? data.annotations : [];
  const deviceType: DeviceType = (['mobile', 'tablet', 'desktop'].includes(data.deviceType)
    ? data.deviceType
    : 'mobile') as DeviceType;

  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName}
      agentRole={data.agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="wireframe"
      status={status}
      editable={false}
      exportable={true}
      onAgentMention={onAgentMention}
      expandedChildren={
        <WireframeExpandedBody
          data={data}
          normalizedComponents={normalizedComponents}
          annotations={annotations}
          deviceType={deviceType}
        />
      }
    >
      <WireframePreview
        data={data}
        normalizedComponents={normalizedComponents}
        deviceType={deviceType}
      />
    </ResultCardShell>
  );
}

const deviceLabels: Record<string, string> = {
  mobile: 'Mobile',
  tablet: 'Tablet',
  desktop: 'Desktop',
};

const deviceColors: Record<string, string> = {
  mobile: '#8b5cf6',
  tablet: '#0891b2',
  desktop: '#059669',
};

const deviceIcons: Record<string, React.ReactNode> = {
  mobile: <Smartphone size={14} />,
  tablet: <Tablet size={14} />,
  desktop: <Monitor size={14} />,
};

/**
 * Inline preview — compact card with tiny thumbnail + prominent expand CTA.
 * The wireframe is NOT meant to be readable inline — it's a visual hint.
 */
function WireframePreview({
  data,
  normalizedComponents,
  deviceType,
}: {
  data: WireframeCardData;
  normalizedComponents: ReturnType<typeof normalizeComponents>;
  deviceType: DeviceType;
}) {
  const deviceColor = deviceColors[data.deviceType] ?? 'var(--stone)';
  const deviceLabel = deviceLabels[data.deviceType] ?? data.deviceType;

  return (
    <div style={{ display: 'flex', gap: 16, alignItems: 'stretch' }}>
      {/* Left: tiny scaled thumbnail */}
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
            deviceType={deviceType}
            components={normalizedComponents}
            noFrame
          />
        </div>
        {/* Subtle fade */}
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

      {/* Right: info + expand CTA */}
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        gap: 10,
        minWidth: 0,
      }}>
        {/* Page name */}
        <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)' }}>
          {data.pageName}
        </div>

        {/* Device badge + component count */}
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
            {deviceIcons[data.deviceType]}
            {deviceLabel}
          </div>
          <span style={{ fontSize: 12, color: 'var(--stone)' }}>
            {normalizedComponents.length} component{normalizedComponents.length !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Expand hint */}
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
  );
}

/**
 * Expanded view — full-width wireframe with annotations.
 * Shown when user clicks the expand button on the card.
 */
function WireframeExpandedBody({
  data,
  normalizedComponents,
  annotations,
  deviceType,
}: {
  data: WireframeCardData;
  normalizedComponents: ReturnType<typeof normalizeComponents>;
  annotations: string[];
  deviceType: DeviceType;
}) {
  const deviceColor = deviceColors[data.deviceType] ?? 'var(--stone)';
  const deviceLabel = deviceLabels[data.deviceType] ?? data.deviceType;

  return (
    <>
      {/* Page name + device badge */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <div style={{ fontSize: 17, fontWeight: 600, color: 'var(--ink)' }}>
          {data.pageName}
        </div>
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
            display: 'flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          {deviceIcons[data.deviceType]}
          {deviceLabel}
        </div>
      </div>

      {/* Full-width wireframe */}
      <div style={{ overflowX: 'auto', padding: '8px 0' }}>
        <WireframeRenderer
          deviceType={deviceType}
          components={normalizedComponents}
          annotations={annotations}
          layoutDescription={data.layoutDescription}
          expanded
        />
      </div>
    </>
  );
}

export const WireframeCard = React.memo(WireframeCardInner);
