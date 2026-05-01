'use client';
import { motion, useReducedMotion } from 'framer-motion';

const DUR = 3;
const T: [number, number, number, number] = [0, 0.22, 0.82, 1];

const lines = [
  { y: 28, x2: 40, delay: 0.32, op: 0.4  },
  { y: 35, x2: 34, delay: 0.44, op: 0.3  },
  { y: 42, x2: 30, delay: 0.56, op: 0.22 },
];

export function DeliverableAnimation() {
  const reduce = useReducedMotion();

  if (reduce) {
    return (
      <svg width="120" height="140" viewBox="0 0 56 64" fill="none" aria-label="Loading deliverable">
        <rect x="10" y="8" width="36" height="48" rx="3" fill="var(--paper)" stroke="var(--whisper)" strokeWidth="1.5" />
        {lines.map((l, i) => (
          <line key={i} x1="16" y1={l.y} x2={l.x2} y2={l.y}
            stroke="var(--stone)" strokeWidth="2" strokeLinecap="round" opacity={l.op} />
        ))}
        <circle cx="40" cy="12" r="7" fill="var(--accent)" />
        <path d="M37 12l2 2 4-4" stroke="var(--paper)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    );
  }

  return (
    <svg width="120" height="140" viewBox="0 0 56 64" fill="none" aria-label="Loading deliverable">
      {/* Document body */}
      <motion.rect
        x="10" y="8" width="36" height="48" rx="3"
        fill="var(--paper)" stroke="var(--whisper)" strokeWidth="1.5"
        animate={{ opacity: [0, 1, 1, 0], y: [8, 0, 0, 8] }}
        transition={{ duration: DUR, repeat: Infinity, times: T, ease: 'easeOut' }}
      />
      {/* Text lines draw in */}
      {lines.map((l, i) => (
        <motion.line
          key={i}
          x1="16" y1={l.y} x2={l.x2} y2={l.y}
          stroke="var(--stone)" strokeWidth="2" strokeLinecap="round"
          animate={{ pathLength: [0, 1, 1, 0], opacity: [0, l.op, l.op, 0] }}
          transition={{ duration: DUR, repeat: Infinity, times: T, delay: l.delay, ease: 'easeOut' }}
        />
      ))}
      {/* Seal circle */}
      <motion.circle
        cx="40" cy="12" r="7" fill="var(--accent)"
        animate={{ opacity: [0, 1, 1, 0], scale: [0, 1, 1, 0] }}
        style={{ transformOrigin: '40px 12px' }}
        transition={{ duration: DUR, repeat: Infinity, times: T, delay: 0.68 }}
      />
      {/* Checkmark path */}
      <motion.path
        d="M37 12l2 2 4-4"
        stroke="var(--paper)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"
        animate={{ pathLength: [0, 1, 1, 0], opacity: [0, 1, 1, 0] }}
        transition={{ duration: DUR, repeat: Infinity, times: T, delay: 0.75, ease: 'easeOut' }}
      />
    </svg>
  );
}
