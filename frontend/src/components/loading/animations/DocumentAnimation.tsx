'use client';
import { motion, useReducedMotion } from 'framer-motion';

const DUR = 2.8;
const T: [number, number, number, number] = [0, 0.2, 0.82, 1];

export function DocumentAnimation() {
  const reduce = useReducedMotion();

  if (reduce) {
    return (
      <svg width="120" height="140" viewBox="0 0 56 64" fill="none" aria-label="Loading document">
        <rect x="6" y="8" width="38" height="50" rx="3" fill="var(--paper)" stroke="var(--whisper)" strokeWidth="1.5" />
        <line x1="12" y1="24" x2="38" y2="24" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
        <line x1="12" y1="33" x2="32" y2="33" stroke="var(--stone)" strokeWidth="2" strokeLinecap="round" opacity={0.45} />
        <line x1="12" y1="42" x2="30" y2="42" stroke="var(--stone)" strokeWidth="2" strokeLinecap="round" opacity={0.3} />
      </svg>
    );
  }

  return (
    <svg width="120" height="140" viewBox="0 0 56 64" fill="none" aria-label="Loading document">
      {/* Page */}
      <motion.rect
        x="6" y="8" width="38" height="50" rx="3"
        fill="var(--paper)" stroke="var(--whisper)" strokeWidth="1.5"
        animate={{ opacity: [0, 1, 1, 0], y: [10, 0, 0, 10] }}
        transition={{ duration: DUR, repeat: Infinity, times: T, ease: 'easeOut' }}
      />
      {/* Text line 1 — accent */}
      <motion.line
        x1="12" y1="24" x2="38" y2="24"
        stroke="var(--accent)" strokeWidth="2" strokeLinecap="round"
        animate={{ pathLength: [0, 1, 1, 0] }}
        transition={{ duration: DUR, repeat: Infinity, times: T, delay: 0.28, ease: 'easeOut' }}
      />
      {/* Text line 2 */}
      <motion.line
        x1="12" y1="33" x2="32" y2="33"
        stroke="var(--stone)" strokeWidth="2" strokeLinecap="round"
        animate={{ pathLength: [0, 1, 1, 0], opacity: [0, 0.45, 0.45, 0] }}
        transition={{ duration: DUR, repeat: Infinity, times: T, delay: 0.44, ease: 'easeOut' }}
      />
      {/* Text line 3 */}
      <motion.line
        x1="12" y1="42" x2="30" y2="42"
        stroke="var(--stone)" strokeWidth="2" strokeLinecap="round"
        animate={{ pathLength: [0, 1, 1, 0], opacity: [0, 0.3, 0.3, 0] }}
        transition={{ duration: DUR, repeat: Infinity, times: T, delay: 0.58, ease: 'easeOut' }}
      />
    </svg>
  );
}
