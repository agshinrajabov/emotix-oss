'use client';

import { ScrollReveal, StaggerContainer, StaggerItem } from '@/components/shared/ScrollReveal';
import { TestimonialCard } from './TestimonialCard';
import { content } from '@/content/landing';
import styles from './Testimonials.module.css';

export function Testimonials() {
  const { testimonials } = content;

  return (
    <section className={styles.section}>
      <div className={styles.container}>
        {/* Featured testimonial */}
        <ScrollReveal>
          <TestimonialCard testimonial={testimonials.featured} featured />
        </ScrollReveal>

        <div className={styles.divider} />

        {/* Secondary testimonials */}
        <StaggerContainer className={styles.secondary} staggerDelay={0.1}>
          {testimonials.secondary.map((testimonial) => (
            <StaggerItem key={testimonial.id}>
              <TestimonialCard testimonial={testimonial} />
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </section>
  );
}
