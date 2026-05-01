'use client';

import { ScrollReveal } from '@/components/shared/ScrollReveal';
import { ProcessStep } from './ProcessStep';
import { content } from '@/content/landing';
import styles from './HowItWorks.module.css';

export function HowItWorks() {
  const { howItWorks } = content;

  return (
    <section id="how-it-works" className={styles.section}>
      <div className={styles.container}>
        <div className={styles.timeline}>
          {howItWorks.steps.map((step, index) => (
            <ScrollReveal key={step.number} delay={index * 0.15}>
              <ProcessStep
                step={step}
                isLast={index === howItWorks.steps.length - 1}
              />
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
}
