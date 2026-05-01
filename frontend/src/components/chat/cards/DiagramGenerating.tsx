'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';

interface DiagramGeneratingProps {
  label: string;
  timeoutMs?: number;
}

/**
 * Shows a generating animation for visual cards (flowchart, ERD) while SVG is pending.
 * After timeout, falls back to a static "could not be generated" message.
 */
export function DiagramGenerating({ label, timeoutMs = 45_000 }: DiagramGeneratingProps) {
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), timeoutMs);
    return () => clearTimeout(timer);
  }, [timeoutMs]);

  if (timedOut) {
    return (
      <div
        style={{
          padding: '20px 16px',
          textAlign: 'center',
          color: 'var(--stone)',
          fontSize: 12,
          fontStyle: 'italic',
          backgroundColor: 'rgba(0,0,0,0.02)',
          borderRadius: 8,
          border: '1px dashed var(--whisper)',
        }}
      >
        {label} could not be generated.
      </div>
    );
  }

  return (
    <div
      style={{
        padding: '24px 16px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 12,
        backgroundColor: 'rgba(0,0,0,0.02)',
        borderRadius: 8,
        border: '1px dashed var(--whisper)',
      }}
    >
      {/* Animated diagram placeholder */}
      <div style={{ position: 'relative', width: 48, height: 48 }}>
        {/* Pulsing nodes */}
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            style={{
              position: 'absolute',
              width: 10,
              height: 10,
              borderRadius: 3,
              backgroundColor: 'var(--accent)',
              top: i === 0 ? 0 : i === 1 ? 19 : 38,
              left: i === 0 ? 19 : i === 1 ? 38 : 0,
            }}
            animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.1, 0.8] }}
            transition={{
              duration: 1.5,
              repeat: Infinity,
              delay: i * 0.3,
              ease: 'easeInOut',
            }}
          />
        ))}
        {/* Connecting lines */}
        <motion.svg
          width={48}
          height={48}
          viewBox="0 0 48 48"
          fill="none"
          style={{ position: 'absolute', top: 0, left: 0 }}
        >
          <motion.line
            x1={24} y1={10} x2={43} y2={24}
            stroke="var(--whisper)"
            strokeWidth={1.5}
            animate={{ opacity: [0.2, 0.6, 0.2] }}
            transition={{ duration: 1.5, repeat: Infinity, delay: 0.15, ease: 'easeInOut' }}
          />
          <motion.line
            x1={43} y1={24} x2={5} y2={43}
            stroke="var(--whisper)"
            strokeWidth={1.5}
            animate={{ opacity: [0.2, 0.6, 0.2] }}
            transition={{ duration: 1.5, repeat: Infinity, delay: 0.45, ease: 'easeInOut' }}
          />
        </motion.svg>
      </div>

      <div style={{ fontSize: 12, color: 'var(--stone)', fontStyle: 'italic' }}>
        Generating {label.toLowerCase()}…
      </div>
    </div>
  );
}
