'use client';

import { motion } from 'framer-motion';
import { Button } from '@/components/shared/Button';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { content } from '@/content/landing';
import { HeroVisual } from './HeroVisual';
import styles from './Hero.module.css';

export function Hero() {
  const { hero } = content;
  const prefersReducedMotion = useReducedMotion();

  const containerVariants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: 0.15,
      },
    },
  };

  const lineVariants = {
    hidden: { opacity: 0, y: 30 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.8,
        ease: [0.16, 1, 0.3, 1],
      },
    },
  };

  const fadeUpVariants = {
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

  // Render without animation for reduced motion preference
  if (prefersReducedMotion) {
    return (
      <section className={styles.hero}>
        <div className={styles.container}>
          <div className={styles.content}>
            <h1 className={styles.headline}>
              {hero.headline.lines.map((line, index) => (
                <span key={index} className={styles.line}>
                  {line}
                </span>
              ))}
            </h1>

            <p className={styles.subheadline}>{hero.subheadline}</p>

            <div className={styles.ctas}>
              <Button
                href={hero.cta.primary.href}
                variant={hero.cta.primary.variant}
                size="lg"
              >
                {hero.cta.primary.label}
              </Button>

              {hero.cta.secondary && (
                <a href={hero.cta.secondary.href} className={styles.secondaryCta}>
                  {hero.cta.secondary.label}
                  {hero.cta.secondary.duration && (
                    <span className={styles.duration}>
                      ({hero.cta.secondary.duration})
                    </span>
                  )}
                </a>
              )}
            </div>
          </div>

          <div className={styles.visual}>
            <HeroVisual />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.hero}>
      <div className={styles.container}>
        <motion.div
          className={styles.content}
          initial="hidden"
          animate="visible"
          variants={containerVariants}
        >
          <h1 className={styles.headline}>
            {hero.headline.lines.map((line, index) => (
              <motion.span
                key={index}
                className={styles.line}
                variants={lineVariants}
              >
                {line}
              </motion.span>
            ))}
          </h1>

          <motion.p
            className={styles.subheadline}
            variants={fadeUpVariants}
          >
            {hero.subheadline}
          </motion.p>

          <motion.div className={styles.ctas} variants={fadeUpVariants}>
            <Button
              href={hero.cta.primary.href}
              variant={hero.cta.primary.variant}
              size="lg"
            >
              {hero.cta.primary.label}
            </Button>

            {hero.cta.secondary && (
              <a href={hero.cta.secondary.href} className={styles.secondaryCta}>
                {hero.cta.secondary.label}
                {hero.cta.secondary.duration && (
                  <span className={styles.duration}>
                    ({hero.cta.secondary.duration})
                  </span>
                )}
              </a>
            )}
          </motion.div>
        </motion.div>

        <motion.div
          className={styles.visual}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 0.5 }}
        >
          <HeroVisual />
        </motion.div>
      </div>
    </section>
  );
}
