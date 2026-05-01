'use client';
import { motion, useReducedMotion } from 'framer-motion';

const DUR = 2.8;
const T: [number, number, number, number] = [0, 0.2, 0.82, 1];

const bars = [
  { x: 14, y: 28, h: 20, delay: 0.18, opacity: 1.0 },
  { x: 23, y: 18, h: 30, delay: 0.30, opacity: 0.75 },
  { x: 32, y: 23, h: 25, delay: 0.42, opacity: 0.55 },
  { x: 41, y: 12, h: 36, delay: 0.54, opacity: 0.38 },
];

export function ChartAnimation() {
  const reduce = useReducedMotion();

  if (reduce) {
    return (
      <svg width="120" height="120" viewBox="0 0 56 56" fill="none" aria-label="Loading analytics">
        <path d="M8 8 L8 48 L48 48" stroke="var(--whisper)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {bars.map((b, i) => (
          <rect key={i} x={b.x} y={b.y} width="7" height={b.h} rx="2" fill="var(--accent)" opacity={b.opacity} />
        ))}
      </svg>
    );
  }

  return (
    <svg width="120" height="120" viewBox="0 0 56 56" fill="none" aria-label="Loading analytics">
      {/* Axis */}
      <motion.path
        d="M8 8 L8 48 L48 48"
        stroke="var(--whisper)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"
        animate={{ pathLength: [0, 1, 1, 0] }}
        transition={{ duration: DUR, repeat: Infinity, times: T, ease: 'easeOut' }}
      />
      {/* Bars grow from baseline */}
      {bars.map((b, i) => (
        <motion.rect
          key={i}
          x={b.x} y={b.y} width="7" height={b.h} rx="2"
          fill="var(--accent)"
          animate={{ opacity: [0, b.opacity, b.opacity, 0], scaleY: [0, 1, 1, 0] }}
          style={{ transformOrigin: `${b.x + 3.5}px 48px` }}
          transition={{ duration: DUR, repeat: Infinity, times: T, delay: b.delay, ease: 'backOut' }}
        />
      ))}
    </svg>
  );
}
