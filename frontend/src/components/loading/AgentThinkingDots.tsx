'use client';

import { useReducedMotion, motion } from 'framer-motion';

interface AgentThinkingDotsProps {
  color?: string;
  count?: number;
}

export function AgentThinkingDots({ color = 'var(--accent)', count = 4 }: AgentThinkingDotsProps) {
  const shouldReduce = useReducedMotion();
  const bars = Array.from({ length: count });

  if (shouldReduce) {
    return (
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 14 }}>
        {bars.map((_, i) => (
          <div
            key={i}
            style={{ width: 3, height: 7, borderRadius: 2, backgroundColor: color, opacity: 0.5 }}
          />
        ))}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 14 }}>
      {bars.map((_, i) => (
        <motion.div
          key={i}
          style={{
            width: 3,
            height: 14,
            borderRadius: 2,
            backgroundColor: color,
            opacity: 0.7,
            originY: 1,
          }}
          animate={{ scaleY: [0.25, 1, 0.25] }}
          transition={{
            duration: 1.4,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: i * 0.15,
            repeatDelay: 0,
          }}
        />
      ))}
    </div>
  );
}
