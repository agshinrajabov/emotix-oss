'use client';

import { ScrollReveal, StaggerContainer, StaggerItem } from '@/components/shared/ScrollReveal';
import { Button } from '@/components/shared/Button';
import styles from './StartupProgram.module.css';

function IconZap() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

function IconTarget() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function IconUsers() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

const BENEFITS = [
  {
    Icon: IconZap,
    title: '300 free credits',
    description: 'Enough to run complete market research, competitor analysis, and a product brief — before spending a dollar.',
  },
  {
    Icon: IconTarget,
    title: 'Built for speed',
    description: 'Skip months of manual research. Get investor-ready insights in hours, not weeks.',
  },
  {
    Icon: IconUsers,
    title: 'AI team in your corner',
    description: 'Our agents work like a dedicated research team — without the headcount cost.',
  },
];

export function StartupProgram() {
  return (
    <section id="startup-program" className={styles.section}>
      <div className={styles.container}>
        <div className={styles.layout}>
          {/* Left column */}
          <div className={styles.textCol}>
            <ScrollReveal>
              <p className={styles.eyebrow}>Emotix for Startups</p>
              <h2 className={styles.headline}>
                <span className={styles.line}>FOR FOUNDERS</span>
                <span className={styles.line}>WHO MOVE FAST.</span>
              </h2>
            </ScrollReveal>

            <ScrollReveal delay={0.1}>
              <p className={styles.lead}>
                Early-stage startups get 300 free credits to validate ideas, research
                competitors, and generate investor-ready briefs.
              </p>
            </ScrollReveal>

            <ScrollReveal delay={0.2}>
              <div className={styles.creditsCallout}>
                <span className={styles.creditsNumber}>300</span>
                <span className={styles.creditsLabel}>free credits<br />for approved startups</span>
              </div>
            </ScrollReveal>

            <ScrollReveal delay={0.3}>
              <Button href="/startups" variant="primary" size="lg">
                Apply Now
              </Button>
            </ScrollReveal>
          </div>

          {/* Right column — benefits */}
          <div className={styles.benefitsCol}>
            <StaggerContainer staggerDelay={0.1}>
              {BENEFITS.map((benefit, i) => (
                <StaggerItem key={i}>
                  <div className={styles.benefit}>
                    <span className={styles.benefitIcon}>
                      <benefit.Icon />
                    </span>
                    <div>
                      <p className={styles.benefitTitle}>{benefit.title}</p>
                      <p className={styles.benefitDescription}>{benefit.description}</p>
                    </div>
                  </div>
                </StaggerItem>
              ))}
            </StaggerContainer>
          </div>
        </div>
      </div>
    </section>
  );
}
