'use client';
import { motion, useReducedMotion } from 'framer-motion';

export function GenericAnimation() {
  const reduce = useReducedMotion();

  if (reduce) {
    return (
      <svg width="112" height="112" viewBox="0 0 48 48" fill="none" aria-label="Loading">
        <circle cx="24" cy="24" r="16"
          stroke="var(--accent)" strokeWidth="2.5" fill="none" strokeLinecap="round"
          strokeDasharray={`${2 * Math.PI * 16 * 0.45}`}
          strokeDashoffset="0"
        />
        <circle cx="24" cy="24" r="3" fill="var(--accent)" />
      </svg>
    );
  }

  return (
    <svg width="112" height="112" viewBox="0 0 48 48" fill="none" aria-label="Loading">
      {/* Spinning arc — group rotates, arc breathes */}
      <motion.g
        style={{ transformOrigin: '24px 24px' }}
        animate={{ rotate: 360 }}
        transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
      >
        <motion.circle
          cx="24" cy="24" r="16"
          stroke="var(--accent)" strokeWidth="2.5" fill="none" strokeLinecap="round"
          animate={{ pathLength: [0.12, 0.72, 0.12] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
        />
      </motion.g>
      {/* Center dot pulse */}
      <motion.circle
        cx="24" cy="24" r="3" fill="var(--accent)"
        animate={{ opacity: [0.45, 1, 0.45], scale: [0.85, 1.1, 0.85] }}
        style={{ transformOrigin: '24px 24px' }}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
      />
    </svg>
  );
}
