'use client';

import { ScrollReveal } from '@/components/shared/ScrollReveal';
import { Heading, Text } from '@/components/shared/Typography';
import { Button } from '@/components/shared/Button';
import { content } from '@/content/landing';
import styles from './Economics.module.css';

export function Economics() {
  const { economics } = content;

  return (
    <section id="economics" className={styles.section}>
      <div className={styles.container}>
        <ScrollReveal>
          <Heading as="h2" size="3xl" className={styles.headline}>
            {economics.headline}
          </Heading>
        </ScrollReveal>

        <ScrollReveal delay={0.1}>
          <div className={styles.comparison}>
            {/* Traditional column */}
            <div className={styles.column}>
              <Text size="sm" weight="semibold" className={styles.columnLabel}>
                {economics.comparison.traditional.label}
              </Text>
              <div className={styles.divider} />

              <div className={styles.items}>
                {economics.comparison.traditional.items.map((item, index) => (
                  <div key={index} className={styles.item}>
                    <span className={styles.itemLabel}>{item.label}</span>
                    <span className={styles.itemValue}>{item.value}</span>
                  </div>
                ))}
              </div>

              <div className={styles.divider} />

              {economics.comparison.traditional.total && (
                <div className={styles.total}>
                  <span className={styles.totalLabel}>
                    {economics.comparison.traditional.total.label}:
                  </span>
                  <span className={styles.totalValue}>
                    {economics.comparison.traditional.total.value}
                  </span>
                </div>
              )}

              {economics.comparison.traditional.timeNote && (
                <Text size="sm" color="stone" className={styles.timeNote}>
                  {economics.comparison.traditional.timeNote}
                </Text>
              )}
            </div>

            {/* Arrow connector */}
            <div className={styles.connector}>→</div>

            {/* Emotix column */}
            <div className={`${styles.column} ${styles.emotixColumn}`}>
              <Text size="sm" weight="semibold" className={styles.columnLabel}>
                {economics.comparison.emotix.label}
              </Text>
              <div className={styles.divider} />

              <div className={styles.items}>
                {economics.comparison.emotix.items.map((item, index) => (
                  <div key={index} className={styles.item}>
                    <span className={styles.itemLabel}>{item.label}</span>
                    <span className={`${styles.itemValue} ${styles.emotixValue}`}>
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>

              <div className={styles.divider} />

              {economics.comparison.emotix.total && (
                <div className={styles.total}>
                  <span className={styles.totalLabel}>
                    {economics.comparison.emotix.total.label}
                  </span>
                  <span className={`${styles.totalValue} ${styles.emotixTotalValue}`}>
                    {economics.comparison.emotix.total.value}
                  </span>
                </div>
              )}

              {economics.comparison.emotix.timeNote && (
                <Text size="sm" color="accent" weight="medium" className={styles.timeNote}>
                  {economics.comparison.emotix.timeNote}
                </Text>
              )}
            </div>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.2}>
          <div className={styles.ctaWrapper}>
            <Button
              href={economics.cta.href}
              variant={economics.cta.variant}
              size="lg"
            >
              {economics.cta.label}
            </Button>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
