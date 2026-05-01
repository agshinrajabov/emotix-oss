'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import styles from './Roast.module.css';

interface RoastShareCardProps {
  shareUrl: string;
  score: number;
  verdict: string;
  url: string;
}

export function RoastShareCard({ shareUrl, score, verdict, url }: RoastShareCardProps) {
  const [copied, setCopied] = useState(false);

  const tweetText = encodeURIComponent(
    `My startup just got roasted: ${score}/100 — "${verdict}" Try yours:`
  );
  const twitterUrl = `https://twitter.com/intent/tweet?text=${tweetText}&url=${encodeURIComponent(shareUrl)}`;
  const linkedInUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const input = document.createElement('input');
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <motion.div
      className={styles.shareCard}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.8, ease: [0.16, 1, 0.3, 1] }}
    >
      <p className={styles.shareTitle}>Share your roast</p>
      <div className={styles.shareButtons}>
        <a
          href={twitterUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.shareButton}
        >
          Share on X
        </a>
        <a
          href={linkedInUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.shareButton}
        >
          LinkedIn
        </a>
        <button onClick={handleCopy} className={styles.shareButton}>
          {copied ? 'Copied!' : 'Copy Link'}
        </button>
      </div>
    </motion.div>
  );
}
