'use client';

import { motion } from 'framer-motion';
import { ProcessStep as ProcessStepType } from '@/types/content';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import styles from './ProcessStep.module.css';

interface ProcessStepProps {
  step: ProcessStepType;
  isLast?: boolean;
}

export function ProcessStep({ step, isLast = false }: ProcessStepProps) {
  const prefersReducedMotion = useReducedMotion();

  const renderExample = () => {
    if (!step.example) return null;

    if (step.example.type === 'input') {
      return (
        <div className={styles.inputExample}>
          <span className={styles.inputQuote}>&ldquo;{step.example.content}&rdquo;</span>
        </div>
      );
    }

    if (step.example.type === 'progress' && Array.isArray(step.example.content)) {
      return (
        <div className={styles.progressExample}>
          {step.example.content.map((item, index) => (
            <div key={index} className={styles.progressItem}>
              <span className={styles.progressDot}>●</span>
              <span className={styles.progressText}>{item}</span>
            </div>
          ))}
        </div>
      );
    }

    return null;
  };

  const content = (
    <>
      <div className={styles.number}>{step.number}</div>
      <div className={styles.content}>
        <div className={styles.divider} />
        <h3 className={styles.title}>{step.title}</h3>
        {renderExample()}
        <p className={styles.description}>{step.description}</p>
        {step.note && <p className={styles.note}>{step.note}</p>}
      </div>
      {!isLast && <div className={styles.connector}>↓</div>}
    </>
  );

  if (prefersReducedMotion) {
    return <div className={styles.step}>{content}</div>;
  }

  return (
    <motion.div
      className={styles.step}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-10%' }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
    >
      {content}
    </motion.div>
  );
}
