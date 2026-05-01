'use client';
import { motion, useReducedMotion } from 'framer-motion';

const DUR = 3.2;
const T: [number, number, number, number] = [0, 0.2, 0.82, 1];

export function WorkspaceAnimation() {
  const reduce = useReducedMotion();

  if (reduce) {
    return (
      <svg width="140" height="140" viewBox="0 0 64 64" fill="none" aria-label="Preparing workspace">
        <line x1="8" y1="46" x2="56" y2="46" stroke="var(--whisper)" strokeWidth="2" strokeLinecap="round" />
        <line x1="32" y1="38" x2="32" y2="46" stroke="var(--stone)" strokeWidth="1.5" strokeLinecap="round" />
        <rect x="14" y="10" width="36" height="26" rx="3" stroke="var(--stone)" strokeWidth="1.5" fill="none" />
        <rect x="18" y="14" width="28" height="18" rx="1" fill="var(--accent)" opacity={0.35} />
        <circle cx="8" cy="28" r="4" fill="var(--accent)" />
        <circle cx="56" cy="28" r="4" fill="var(--accent)" opacity={0.55} />
      </svg>
    );
  }

  return (
    <svg width="140" height="140" viewBox="0 0 64 64" fill="none" aria-label="Preparing workspace">
      {/* Desk surface */}
      <motion.line
        x1="8" y1="46" x2="56" y2="46"
        stroke="var(--whisper)" strokeWidth="2" strokeLinecap="round"
        animate={{ pathLength: [0, 1, 1, 0] }}
        transition={{ duration: DUR, repeat: Infinity, times: T, ease: 'easeOut' }}
      />
      {/* Monitor stand */}
      <motion.line
        x1="32" y1="38" x2="32" y2="46"
        stroke="var(--stone)" strokeWidth="1.5" strokeLinecap="round"
        animate={{ opacity: [0, 0.6, 0.6, 0] }}
        transition={{ duration: DUR, repeat: Infinity, times: T, delay: 0.18 }}
      />
      {/* Monitor frame */}
      <motion.rect
        x="14" y="10" width="36" height="26" rx="3"
        stroke="var(--stone)" strokeWidth="1.5" fill="none"
        animate={{ opacity: [0, 1, 1, 0] }}
        transition={{ duration: DUR, repeat: Infinity, times: T, delay: 0.22 }}
      />
      {/* Screen glow */}
      <motion.rect
        x="18" y="14" width="28" height="18" rx="1" fill="var(--accent)"
        animate={{ opacity: [0, 0, 0.28, 0.48, 0.28, 0] }}
        transition={{ duration: DUR, repeat: Infinity, times: [0, 0.28, 0.4, 0.58, 0.82, 1], delay: 0.38 }}
      />
      {/* Agent left */}
      <motion.circle
        cx="8" cy="28" r="4" fill="var(--accent)"
        animate={{ opacity: [0, 0.85, 0.85, 0], scale: [0, 1, 1, 0] }}
        style={{ transformOrigin: '8px 28px' }}
        transition={{ duration: DUR, repeat: Infinity, times: T, delay: 0.48 }}
      />
      {/* Agent right */}
      <motion.circle
        cx="56" cy="28" r="4" fill="var(--accent)"
        animate={{ opacity: [0, 0.55, 0.55, 0], scale: [0, 1, 1, 0] }}
        style={{ transformOrigin: '56px 28px' }}
        transition={{ duration: DUR, repeat: Infinity, times: T, delay: 0.62 }}
      />
    </svg>
  );
}
