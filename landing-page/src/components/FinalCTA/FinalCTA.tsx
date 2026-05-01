'use client';

import { motion } from 'framer-motion';
import { Button } from '@/components/shared/Button';
import { Text } from '@/components/shared/Typography';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { content } from '@/content/landing';
import styles from './FinalCTA.module.css';

export function FinalCTA() {
  const { finalCTA } = content;
  const prefersReducedMotion = useReducedMotion();

  const lineVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.6,
        ease: [0.16, 1, 0.3, 1],
      },
    },
  };

  const containerVariants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  if (prefersReducedMotion) {
    return (
      <section className={styles.section}>
        <div className={styles.container}>
          <h2 className={styles.headline}>
            {finalCTA.headline.lines.map((line, index) => (
              <span key={index} className={styles.line}>
                {line}
              </span>
            ))}
          </h2>
          <Text size="lg" color="stone" className={styles.subheadline}>
            {finalCTA.subheadline}
          </Text>
          <Button
            href={finalCTA.cta.href}
            variant={finalCTA.cta.variant}
            size="lg"
          >
            {finalCTA.cta.label}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.section}>
      <motion.div
        className={styles.container}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: '-20%' }}
        variants={containerVariants}
      >
        <h2 className={styles.headline}>
          {finalCTA.headline.lines.map((line, index) => (
            <motion.span key={index} className={styles.line} variants={lineVariants}>
              {line}
            </motion.span>
          ))}
        </h2>
        <motion.div variants={lineVariants}>
          <Text size="lg" color="stone" className={styles.subheadline}>
            {finalCTA.subheadline}
          </Text>
        </motion.div>
        <motion.div variants={lineVariants}>
          <Button
            href={finalCTA.cta.href}
            variant={finalCTA.cta.variant}
            size="lg"
          >
            {finalCTA.cta.label}
          </Button>
        </motion.div>
      </motion.div>
    </section>
  );
}
