import { Testimonial } from '@/types/content';
import styles from './TestimonialCard.module.css';

interface TestimonialCardProps {
  testimonial: Testimonial;
  featured?: boolean;
}

export function TestimonialCard({ testimonial, featured = false }: TestimonialCardProps) {
  return (
    <blockquote className={`${styles.card} ${featured ? styles.featured : ''}`}>
      <p className={styles.quote}>&ldquo;{testimonial.quote}&rdquo;</p>
      <footer className={styles.author}>
        <div className={styles.divider} />
        <span className={styles.name}>{testimonial.author.name}</span>
        <span className={styles.details}>
          {testimonial.author.title}, {testimonial.author.company} • {testimonial.author.fundingStage}
        </span>
      </footer>
    </blockquote>
  );
}
