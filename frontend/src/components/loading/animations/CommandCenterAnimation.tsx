'use client';
import { motion, useReducedMotion } from 'framer-motion';

const DUR = 3;
const T: [number, number, number, number] = [0, 0.2, 0.82, 1];

const panels = [
  { x: 27, y: 6,  delay: 0.0,  opacity: 0.85 },  // top
  { x: 51, y: 29, delay: 0.2,  opacity: 0.65 },  // right
  { x: 27, y: 52, delay: 0.4,  opacity: 0.5  },  // bottom
  { x: 3,  y: 29, delay: 0.6,  opacity: 0.38 },  // left
];

export function CommandCenterAnimation() {
  const reduce = useReducedMotion();

  if (reduce) {
    return (
      <svg width="140" height="140" viewBox="0 0 64 64" fill="none" aria-label="Initializing command center">
        <circle cx="32" cy="32" r="5" fill="var(--accent)" />
        {panels.map((p, i) => (
          <rect key={i} x={p.x} y={p.y} width="10" height="6" rx="2"
            fill="var(--whisper)" stroke="var(--accent)" strokeWidth="1" opacity={p.opacity} />
        ))}
      </svg>
    );
  }

  return (
    <svg width="140" height="140" viewBox="0 0 64 64" fill="none" aria-label="Initializing command center">
      {/* Center dot — steady pulse */}
      <motion.circle
        cx="32" cy="32" r="5" fill="var(--accent)"
        animate={{ opacity: [0.5, 1, 0.5], scale: [0.88, 1.12, 0.88] }}
        style={{ transformOrigin: '32px 32px' }}
        transition={{ duration: DUR, repeat: Infinity, ease: 'easeInOut' }}
      />
      {/* Orbital group — slow continuous rotation */}
      <motion.g
        style={{ transformOrigin: '32px 32px' }}
        animate={{ rotate: 360 }}
        transition={{ duration: 10, repeat: Infinity, ease: 'linear' }}
      >
        {panels.map((p, i) => (
          <motion.rect
            key={i}
            x={p.x} y={p.y} width="10" height="6" rx="2"
            fill="var(--whisper)" stroke="var(--accent)" strokeWidth="1"
            animate={{ opacity: [0, p.opacity, p.opacity, 0] }}
            transition={{ duration: DUR, repeat: Infinity, times: T, delay: p.delay }}
          />
        ))}
      </motion.g>
    </svg>
  );
}
