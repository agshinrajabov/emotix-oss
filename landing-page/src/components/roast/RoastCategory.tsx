'use client';

import { motion } from 'framer-motion';
import styles from './Roast.module.css';

interface RoastCategoryProps {
  name: string;
  score: number;
  comment: string;
  delay?: number;
}

const categoryLabels: Record<string, string> = {
  clarity: 'Clarity',
  trust: 'Trust',
  cta: 'CTA',
  design: 'Design',
  mobile: 'Mobile',
  pricing: 'Pricing',
};

function getScoreColor(score: number): string {
  if (score <= 3) return 'var(--score-low, #ef4444)';
  if (score <= 6) return 'var(--score-mid, #f59e0b)';
  return 'var(--score-high, #10b981)';
}

export function RoastCategory({ name, score, comment, delay = 0 }: RoastCategoryProps) {
  return (
    <motion.div
      className={styles.category}
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className={styles.categoryHeader}>
        <span className={styles.categoryName}>{categoryLabels[name] || name}</span>
        <span className={styles.categoryScore} style={{ color: getScoreColor(score) }}>
          {score}/10
        </span>
      </div>
      <div className={styles.scoreBarTrack}>
        <motion.div
          className={styles.scoreBarFill}
          style={{ backgroundColor: getScoreColor(score) }}
          initial={{ width: '0%' }}
          animate={{ width: `${score * 10}%` }}
          transition={{ duration: 0.8, delay: delay + 0.2, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
      <p className={styles.categoryComment}>{comment}</p>
    </motion.div>
  );
}
