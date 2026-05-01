'use client';

import { useReducedMotion, motion } from 'framer-motion';

export function CardStreamPulse() {
  const shouldReduce = useReducedMotion();

  if (shouldReduce) return null;

  return (
    <motion.div
      style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: 3,
        overflow: 'hidden',
        borderRadius: '0 0 inherit inherit',
      }}
    >
      <motion.div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          height: '100%',
          width: '50%',
          background: 'linear-gradient(90deg, transparent 0%, var(--accent) 40%, var(--accent) 60%, transparent 100%)',
          boxShadow: '0 0 6px 1px var(--accent)',
          opacity: 0.85,
          borderRadius: 2,
        }}
        animate={{ x: ['-100%', '200%'] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
      />
    </motion.div>
  );
}
