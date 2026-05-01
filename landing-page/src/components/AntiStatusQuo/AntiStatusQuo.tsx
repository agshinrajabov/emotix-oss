'use client';

import { ScrollReveal, StaggerContainer, StaggerItem } from '@/components/shared/ScrollReveal';
import { Heading, Text, Display, Caption } from '@/components/shared/Typography';
import { content } from '@/content/landing';
import styles from './AntiStatusQuo.module.css';

export function AntiStatusQuo() {
  const { antiStatusQuo } = content;

  return (
    <section className={styles.section} data-theme="dark">
      <div className={styles.container}>
        <ScrollReveal>
          <Caption uppercase className={styles.sectionLabel}>
            {antiStatusQuo.sectionLabel}
          </Caption>
        </ScrollReveal>

        <div className={styles.divider} />

        <ScrollReveal delay={0.1}>
          <blockquote className={styles.quote}>
            <Text size="xl" color="inherit" leading="relaxed" className={styles.quoteText}>
              &ldquo;{antiStatusQuo.quote.text}&rdquo;
            </Text>
            <footer className={styles.attribution}>
              <Text size="sm" color="inherit">
                {antiStatusQuo.quote.attribution}
              </Text>
            </footer>
          </blockquote>
        </ScrollReveal>

        <div className={styles.divider} />

        <StaggerContainer className={styles.statistics} staggerDelay={0.1}>
          {antiStatusQuo.statistics.map((stat, index) => (
            <StaggerItem key={index} className={styles.stat}>
              <Display className={styles.statValue}>{stat.value}</Display>
              <Text size="sm" color="inherit" weight="medium" className={styles.statLabel}>
                {stat.label}
              </Text>
              {stat.sublabel && (
                <Text size="sm" color="inherit" className={styles.statSublabel}>
                  {stat.sublabel}
                </Text>
              )}
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </section>
  );
}
