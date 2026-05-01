'use client';

import React from 'react';
import type { DeviceType } from '@/lib/wireframe/design-tokens';

interface DeviceFrameProps {
  deviceType: DeviceType;
  children: React.ReactNode;
}

/**
 * Clean, minimal device frames — Miro-style wireframe aesthetic.
 * Less chrome, more content focus.
 */
export function DeviceFrame({ deviceType, children }: DeviceFrameProps) {
  if (deviceType === 'mobile') return <PhoneFrame>{children}</PhoneFrame>;
  if (deviceType === 'tablet') return <TabletFrame>{children}</TabletFrame>;
  return <BrowserFrame>{children}</BrowserFrame>;
}

function PhoneFrame({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        display: 'inline-block',
        backgroundColor: '#222',
        borderRadius: 36,
        padding: '12px 8px',
        boxShadow: '0 8px 40px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.06)',
        maxWidth: '100%',
      }}
    >
      {/* Notch / Dynamic Island */}
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
        <div
          style={{
            width: 80,
            height: 22,
            backgroundColor: '#222',
            borderRadius: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: '#333' }} />
        </div>
      </div>

      {/* Screen */}
      <div style={{
        borderRadius: 24,
        overflow: 'hidden',
        backgroundColor: '#fff',
      }}>
        {children}
      </div>

      {/* Home indicator */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
        <div style={{
          width: 100,
          height: 4,
          backgroundColor: '#555',
          borderRadius: 2,
        }} />
      </div>
    </div>
  );
}

function TabletFrame({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        display: 'inline-block',
        backgroundColor: '#2a2a2a',
        borderRadius: 24,
        padding: '16px 12px',
        boxShadow: '0 8px 40px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.06)',
        maxWidth: '100%',
      }}
    >
      {/* Camera */}
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
        <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: '#444' }} />
      </div>

      {/* Screen */}
      <div style={{
        borderRadius: 12,
        overflow: 'hidden',
        backgroundColor: '#fff',
      }}>
        {children}
      </div>

      {/* Home indicator */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 10 }}>
        <div style={{
          width: 120,
          height: 4,
          backgroundColor: '#555',
          borderRadius: 2,
        }} />
      </div>
    </div>
  );
}

function BrowserFrame({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        display: 'inline-block',
        backgroundColor: '#fff',
        borderRadius: 12,
        boxShadow: '0 8px 40px rgba(0,0,0,0.10), 0 2px 8px rgba(0,0,0,0.04)',
        overflow: 'hidden',
        border: '1px solid #e0e0e0',
        maxWidth: '100%',
      }}
    >
      {/* Browser chrome */}
      <div
        style={{
          height: 40,
          backgroundColor: '#f5f5f5',
          borderBottom: '1px solid #e0e0e0',
          display: 'flex',
          alignItems: 'center',
          padding: '0 16px',
          gap: 12,
        }}
      >
        {/* Traffic lights */}
        <div style={{ display: 'flex', gap: 7 }}>
          <div style={{ width: 11, height: 11, borderRadius: '50%', backgroundColor: '#ff5f57' }} />
          <div style={{ width: 11, height: 11, borderRadius: '50%', backgroundColor: '#febc2e' }} />
          <div style={{ width: 11, height: 11, borderRadius: '50%', backgroundColor: '#28c840' }} />
        </div>
        {/* URL bar */}
        <div
          style={{
            flex: 1,
            height: 26,
            backgroundColor: '#fff',
            borderRadius: 6,
            border: '1px solid #e0e0e0',
            display: 'flex',
            alignItems: 'center',
            paddingLeft: 12,
            fontSize: 12,
            color: '#999',
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          }}
        >
          yourapp.com
        </div>
      </div>

      {/* Content */}
      <div style={{ backgroundColor: '#fff' }}>
        {children}
      </div>
    </div>
  );
}
