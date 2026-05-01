'use client';
import { motion, useReducedMotion } from 'framer-motion';

const DUR = 2.8;
const T: [number, number, number, number] = [0, 0.2, 0.82, 1];

const rows = [
  { y: 4,  iconCy: 11, lineX2: 44, bgOp: 0.6, iconOp: 1.0,  lineOp: 0.4,  delay: 0.0  },
  { y: 21, iconCy: 28, lineX2: 40, bgOp: 0.5, iconOp: 0.75, lineOp: 0.32, delay: 0.2  },
  { y: 38, iconCy: 45, lineX2: 36, bgOp: 0.4, iconOp: 0.55, lineOp: 0.26, delay: 0.4  },
];

export function ProjectListAnimation() {
  const reduce = useReducedMotion();

  if (reduce) {
    return (
      <svg width="120" height="120" viewBox="0 0 56 56" fill="none" aria-label="Loading projects">
        {rows.map((r, i) => (
          <g key={i}>
            <rect x="4" y={r.y} width="48" height="14" rx="4" fill="var(--whisper)" opacity={r.bgOp} />
            <circle cx="14" cy={r.iconCy} r="4" fill="var(--accent)" opacity={r.iconOp} />
            <line x1="22" y1={r.iconCy} x2={r.lineX2} y2={r.iconCy}
              stroke="var(--stone)" strokeWidth="2" strokeLinecap="round" opacity={r.lineOp} />
          </g>
        ))}
      </svg>
    );
  }

  return (
    <svg width="120" height="120" viewBox="0 0 56 56" fill="none" aria-label="Loading projects">
      {rows.map((r, i) => (
        <motion.g
          key={i}
          animate={{ opacity: [0, 1, 1, 0], x: [14, 0, 0, 14] }}
          transition={{ duration: DUR, repeat: Infinity, times: T, delay: r.delay, ease: 'easeOut' }}
        >
          <rect x="4" y={r.y} width="48" height="14" rx="4" fill="var(--whisper)" opacity={r.bgOp} />
          <circle cx="14" cy={r.iconCy} r="4" fill="var(--accent)" opacity={r.iconOp} />
          <line x1="22" y1={r.iconCy} x2={r.lineX2} y2={r.iconCy}
            stroke="var(--stone)" strokeWidth="2" strokeLinecap="round" opacity={r.lineOp} />
        </motion.g>
      ))}
    </svg>
  );
}
