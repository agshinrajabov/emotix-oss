'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Deliverable } from '@/types/content';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { DeliverableVisual } from './DeliverableVisual';
import styles from './DeliverableCard.module.css';

interface DeliverableCardProps {
  deliverable: Deliverable;
}

export function DeliverableCard({ deliverable }: DeliverableCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const [isHovered, setIsHovered] = useState(false);

  const cardContent = (
    <>
      <div className={styles.preview}>
        <DeliverableVisual id={deliverable.id} isHovered={isHovered} />
      </div>
      <div className={styles.info}>
        <h3 className={styles.title}>{deliverable.title}</h3>
        <p className={styles.description}>{deliverable.description}</p>
      </div>
    </>
  );

  if (prefersReducedMotion) {
    return (
      <div
        className={styles.card}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {cardContent}
      </div>
    );
  }

  return (
    <motion.div
      className={styles.card}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      onHoverStart={() => setIsHovered(true)}
      onHoverEnd={() => setIsHovered(false)}
    >
      {cardContent}
    </motion.div>
  );
}
