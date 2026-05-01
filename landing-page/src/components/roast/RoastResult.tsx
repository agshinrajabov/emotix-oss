'use client';

import { motion } from 'framer-motion';
import { RoastCategory } from './RoastCategory';
import { RoastShareCard } from './RoastShareCard';
import { RoastUpsell } from './RoastUpsell';
import type { RoastData } from '@/lib/roast-api';
import styles from './Roast.module.css';

interface RoastResultProps {
  data: RoastData;
}

function getScoreLabel(score: number): string {
  if (score >= 80) return 'Impressive!';
  if (score >= 60) return 'Not bad';
  if (score >= 40) return 'Needs work';
  if (score >= 20) return 'Ouch';
  return 'Brutal';
}

function getScoreColor(score: number): string {
  if (score >= 70) return 'var(--score-high, #10b981)';
  if (score >= 40) return 'var(--score-mid, #f59e0b)';
  return 'var(--score-low, #ef4444)';
}

export function RoastResult({ data }: RoastResultProps) {
  const { roast, lighthouse, screenshotUrl, shareUrl, url } = data;

  return (
    <div className={styles.resultContainer}>
      {/* Screenshot */}
      {screenshotUrl && (
        <motion.div
          className={styles.screenshotWrapper}
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
        >
          <img src={screenshotUrl} alt={`Screenshot of ${url}`} className={styles.screenshot} />
        </motion.div>
      )}

      {/* Overall Score */}
      <motion.div
        className={styles.scoreSection}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
      >
        <div className={styles.scoreCircle} style={{ borderColor: getScoreColor(roast.overallScore) }}>
          <span className={styles.scoreNumber} style={{ color: getScoreColor(roast.overallScore) }}>
            {roast.overallScore}
          </span>
          <span className={styles.scoreMax}>/100</span>
        </div>
        <span className={styles.scoreLabel}>{getScoreLabel(roast.overallScore)}</span>
      </motion.div>

      {/* Verdict */}
      <motion.p
        className={styles.verdict}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.3 }}
      >
        &ldquo;{roast.verdict}&rdquo;
      </motion.p>

      {/* Lighthouse badges */}
      <motion.div
        className={styles.lighthouseBadges}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
      >
        {Object.entries(lighthouse).map(([key, value]) => (
          <span key={key} className={styles.lighthouseBadge}>
            {key === 'bestPractices' ? 'Best Practices' : key.charAt(0).toUpperCase() + key.slice(1)}: {value}
          </span>
        ))}
      </motion.div>

      {/* Categories */}
      <div className={styles.categoriesSection}>
        <h3 className={styles.sectionTitle}>Breakdown</h3>
        {roast.categories.map((cat, i) => (
          <RoastCategory
            key={cat.name}
            name={cat.name}
            score={cat.score}
            comment={cat.comment}
            delay={0.1 * i}
          />
        ))}
      </div>

      {/* Top Fixes */}
      <motion.div
        className={styles.fixesSection}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.7 }}
      >
        <h3 className={styles.sectionTitle}>Top 3 Fixes</h3>
        <ol className={styles.fixesList}>
          {roast.topFixes.map((fix, i) => (
            <li key={i} className={styles.fixItem}>{fix}</li>
          ))}
        </ol>
      </motion.div>

      {/* Share */}
      <RoastShareCard
        shareUrl={shareUrl}
        score={roast.overallScore}
        verdict={roast.verdict}
        url={url}
      />

      {/* Upsell */}
      <RoastUpsell />
    </div>
  );
}
