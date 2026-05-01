'use client';

import { motion } from 'framer-motion';

// 3 satellite dots at 120° intervals around a center point
// Represents agents assembling around your workspace
const CX = 36;
const CY = 36;
const R = 19;

const satellites = [-90, 30, 150].map((deg, i) => {
  const rad = (deg * Math.PI) / 180;
  return {
    x: CX + R * Math.cos(rad),
    y: CY + R * Math.sin(rad),
    delay: i * 0.22,
  };
});

export function GridAnimation() {
  return (
    <svg width="72" height="72" viewBox="0 0 72 72" fill="none">
      {/* Connecting lines: draw in after each satellite appears */}
      {satellites.map((s, i) => (
        <motion.path
          key={`line-${i}`}
          d={`M ${CX} ${CY} L ${s.x} ${s.y}`}
          stroke="var(--accent)"
          strokeWidth={0.8}
          strokeLinecap="round"
          animate={{
            pathLength: [0, 1, 1, 0],
            opacity: [0, 0.2, 0.2, 0],
          }}
          transition={{
            duration: 2.6,
            repeat: Infinity,
            delay: s.delay + 0.35,
            times: [0, 0.25, 0.7, 1],
            ease: 'easeInOut',
          }}
        />
      ))}

      {/* Outer ripple ring */}
      <motion.circle
        cx={CX} cy={CY} r={7}
        stroke="var(--accent)"
        strokeWidth={1}
        fill="none"
        animate={{ r: [7, 26], opacity: [0.35, 0] }}
        transition={{
          duration: 2.6,
          repeat: Infinity,
          ease: 'easeOut',
          delay: 0.9,
        }}
      />

      {/* Center dot — steady pulse */}
      <motion.circle
        cx={CX} cy={CY} r={5}
        fill="var(--accent)"
        animate={{ opacity: [0.55, 1, 0.55], r: [4.5, 5, 4.5] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Satellite dots — fade in/hold/fade out with stagger */}
      {satellites.map((s, i) => (
        <motion.circle
          key={`dot-${i}`}
          cx={s.x}
          cy={s.y}
          r={3.5}
          fill="var(--accent)"
          animate={{ opacity: [0, 0.75, 0.75, 0] }}
          transition={{
            duration: 2.6,
            repeat: Infinity,
            delay: s.delay,
            times: [0, 0.18, 0.72, 1],
            ease: 'easeInOut',
          }}
        />
      ))}
    </svg>
  );
}
