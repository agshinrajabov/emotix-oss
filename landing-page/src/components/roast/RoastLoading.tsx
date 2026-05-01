'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import styles from './Roast.module.css';

const LOADING_MESSAGES = [
  'Visiting your site...',
  'Looking for your CTA... still looking...',
  'Counting stock photos...',
  'Reading your About page with a straight face...',
  'Judging your font choices...',
  'Checking if anyone can tell what you do...',
  'Analyzing your pricing page... if you have one...',
  'Searching for social proof...',
  'Evaluating your headline for buzzword density...',
];

export function RoastLoading() {
  const [messageIndex, setMessageIndex] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const msgInterval = setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 2500);
    return () => clearInterval(msgInterval);
  }, []);

  useEffect(() => {
    const progressInterval = setInterval(() => {
      setProgress((prev) => {
        if (prev < 30) return prev + 3;
        if (prev < 60) return prev + 1.5;
        if (prev < 85) return prev + 0.5;
        return prev;
      });
    }, 200);
    return () => clearInterval(progressInterval);
  }, []);

  return (
    <div className={styles.loadingContainer}>
      <div className={styles.progressBar}>
        <motion.div
          className={styles.progressFill}
          initial={{ width: '0%' }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        />
      </div>
      <AnimatePresence mode="wait">
        <motion.p
          key={messageIndex}
          className={styles.loadingMessage}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.3 }}
        >
          {LOADING_MESSAGES[messageIndex]}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}
