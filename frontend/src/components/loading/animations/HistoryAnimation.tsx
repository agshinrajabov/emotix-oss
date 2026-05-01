'use client';
import { motion, useReducedMotion } from 'framer-motion';

const DUR = 2.8;
const T: [number, number, number, number] = [0, 0.2, 0.82, 1];

const nodes = [
  { cy: 14, branchEnd: 38, delay: 0.22, nodeOp: 1.0, branchOp: 0.4 },
  { cy: 32, branchEnd: 34, delay: 0.4,  nodeOp: 0.8, branchOp: 0.35 },
  { cy: 50, branchEnd: 30, delay: 0.58, nodeOp: 0.6, branchOp: 0.28 },
];

export function HistoryAnimation() {
  const reduce = useReducedMotion();

  if (reduce) {
    return (
      <svg width="104" height="140" viewBox="0 0 48 64" fill="none" aria-label="Loading history">
        <line x1="16" y1="8" x2="16" y2="56" stroke="var(--whisper)" strokeWidth="2" strokeLinecap="round" />
        {nodes.map((n, i) => (
          <g key={i}>
            <circle cx="16" cy={n.cy} r="4" fill="var(--accent)" opacity={n.nodeOp} />
            <line x1="20" y1={n.cy} x2={n.branchEnd} y2={n.cy}
              stroke="var(--stone)" strokeWidth="1.5" strokeLinecap="round" opacity={n.branchOp} />
          </g>
        ))}
      </svg>
    );
  }

  return (
    <svg width="104" height="140" viewBox="0 0 48 64" fill="none" aria-label="Loading history">
      {/* Vertical timeline */}
      <motion.line
        x1="16" y1="8" x2="16" y2="56"
        stroke="var(--whisper)" strokeWidth="2" strokeLinecap="round"
        animate={{ pathLength: [0, 1, 1, 0] }}
        transition={{ duration: DUR, repeat: Infinity, times: T, ease: 'easeOut' }}
      />
      {nodes.map((n, i) => (
        <g key={i}>
          {/* Node dot */}
          <motion.circle
            cx="16" cy={n.cy} r="4" fill="var(--accent)"
            animate={{ opacity: [0, n.nodeOp, n.nodeOp, 0], scale: [0, 1, 1, 0] }}
            style={{ transformOrigin: `16px ${n.cy}px` }}
            transition={{ duration: DUR, repeat: Infinity, times: T, delay: n.delay }}
          />
          {/* Branch */}
          <motion.line
            x1="20" y1={n.cy} x2={n.branchEnd} y2={n.cy}
            stroke="var(--stone)" strokeWidth="1.5" strokeLinecap="round"
            animate={{ pathLength: [0, 1, 1, 0], opacity: [0, n.branchOp, n.branchOp, 0] }}
            transition={{ duration: DUR, repeat: Infinity, times: T, delay: n.delay + 0.14 }}
          />
        </g>
      ))}
    </svg>
  );
}
