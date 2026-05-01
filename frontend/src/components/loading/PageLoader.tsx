'use client';

import React from 'react';
import { useReducedMotion, motion } from 'framer-motion';

interface PageLoaderProps {
  label?: string;
  size?: 'sm' | 'lg';
}

export function PageLoader({ label, size = 'sm' }: PageLoaderProps) {
  const shouldReduce = useReducedMotion();
  const scale = size === 'lg' ? 2 : 1;

  const dotSize = 8 * scale;
  const middleSize = 20 * scale;
  const outerSize = 32 * scale;

  const ringStyle = (s: number): React.CSSProperties => ({
    position: 'absolute',
    width: s,
    height: s,
    borderRadius: '50%',
    backgroundColor: 'var(--accent)',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
  });

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        width: '100%',
        minHeight: '100vh',
        backgroundColor: 'var(--paper)',
      }}
    >
      <div style={{ position: 'relative', width: outerSize, height: outerSize }}>
        {/* Outer ring */}
        {shouldReduce ? (
          <div style={{ ...ringStyle(outerSize), opacity: 0.08 }} />
        ) : (
          <motion.div
            style={ringStyle(outerSize)}
            animate={{ scale: [1, 1.8], opacity: [0.15, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeOut', delay: 0.8 }}
          />
        )}

        {/* Middle ring */}
        {shouldReduce ? (
          <div style={{ ...ringStyle(middleSize), opacity: 0.18 }} />
        ) : (
          <motion.div
            style={ringStyle(middleSize)}
            animate={{ scale: [1, 1.5], opacity: [0.3, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeOut', delay: 0.4 }}
          />
        )}

        {/* Inner dot */}
        {shouldReduce ? (
          <div style={{ ...ringStyle(dotSize), opacity: 0.8 }} />
        ) : (
          <motion.div
            style={ringStyle(dotSize)}
            animate={{ opacity: [0.6, 1, 0.6] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}
      </div>

      {label && (
        <span
          style={{
            fontSize: 12,
            color: 'var(--stone)',
            fontWeight: 400,
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
}
