'use client';

import { motion } from 'framer-motion';
import styles from './Roast.module.css';

export function RoastUpsell() {
  return (
    <motion.section
      className={styles.upsell}
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-50px' }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className={styles.upsellDivider} />
      <h3 className={styles.upsellHeading}>
        Your landing page needs work.<br />
        But is your startup idea solid?
      </h3>
      <p className={styles.upsellText}>
        Emotix turns your idea into market research, competitor analysis,
        and a product strategy — in minutes.
      </p>
      <a
        href="https://app.emotix.co/signup?utm_source=roast_tool&utm_medium=results_cta"
        className={styles.upsellCta}
        target="_blank"
        rel="noopener noreferrer"
      >
        Try Emotix Free →
      </a>
    </motion.section>
  );
}
