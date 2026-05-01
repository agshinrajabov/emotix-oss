'use client';

import { ScrollReveal, StaggerContainer, StaggerItem } from '@/components/shared/ScrollReveal';
import { Heading } from '@/components/shared/Typography';
import { Button } from '@/components/shared/Button';
import { DeliverableCard } from './DeliverableCard';
import { content } from '@/content/landing';
import styles from './Deliverables.module.css';

export function Deliverables() {
  const { deliverables } = content;

  return (
    <section id="deliverables" className={styles.section}>
      <div className={styles.container}>
        <ScrollReveal>
          <Heading as="h2" size="3xl" className={styles.headline}>
            {deliverables.headline}
          </Heading>
        </ScrollReveal>

        <StaggerContainer className={styles.grid} staggerDelay={0.08}>
          {deliverables.deliverables.map((deliverable) => (
            <StaggerItem key={deliverable.id}>
              <DeliverableCard deliverable={deliverable} />
            </StaggerItem>
          ))}
        </StaggerContainer>

        <ScrollReveal delay={0.4}>
          <div className={styles.ctaWrapper}>
            <Button
              href={deliverables.cta.href}
              variant={deliverables.cta.variant}
            >
              {deliverables.cta.label}
            </Button>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
