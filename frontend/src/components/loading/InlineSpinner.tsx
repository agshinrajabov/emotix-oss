'use client';

import { useReducedMotion, motion } from 'framer-motion';

interface InlineSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  color?: string;
}

const sizeMap = { sm: 14, md: 16, lg: 20 };

export function InlineSpinner({ size = 'md', color = 'currentColor' }: InlineSpinnerProps) {
  const shouldReduce = useReducedMotion();
  const px = sizeMap[size];
  const r = (px - 3) / 2;
  const cx = px / 2;
  const circumference = 2 * Math.PI * r;

  if (shouldReduce) {
    return (
      <svg width={px} height={px} viewBox={`0 0 ${px} ${px}`} fill="none" style={{ flexShrink: 0 }}>
        <circle
          cx={cx}
          cy={cx}
          r={r}
          stroke={color}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * 0.6}
          transform={`rotate(-90 ${cx} ${cx})`}
        />
      </svg>
    );
  }

  return (
    <motion.div
      style={{ width: px, height: px, flexShrink: 0, display: 'flex' }}
      animate={{ rotate: 360 }}
      transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}
    >
      <svg width={px} height={px} viewBox={`0 0 ${px} ${px}`} fill="none">
        <motion.circle
          cx={cx}
          cy={cx}
          r={r}
          stroke={color}
          strokeWidth={1.5}
          strokeLinecap="round"
          transform={`rotate(-90 ${cx} ${cx})`}
          animate={{ pathLength: [0.08, 0.75, 0.08] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        />
      </svg>
    </motion.div>
  );
}
