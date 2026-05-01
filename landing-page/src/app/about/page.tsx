import { Navigation } from '@/components/Navigation';
import { Footer } from '@/components/Footer';
import styles from '@/styles/interior.module.css';

export default function AboutPage() {
    return (
        <div className={styles.main}>
            <Navigation />

            <header className={styles.hero}>
                <div className={styles.container}>
                    <h1 className={styles.title}>Stop Guessing. Start Knowing.</h1>
                    <p className={styles.subtitle}>
                        Emotix was built by former product managers and founders who were exhausted by the 6-week cycle of manual market validation.
                    </p>
                </div>
            </header>

            <main className={styles.content}>
                <div className={styles.container}>

                    <div className={styles.prose}>
                        <h2>The Problem</h2>
                        <p>
                            In 2024, the cost to build software dropped to near-zero. But the cost to figure out <em>what</em> to build remained exactly the same: weeks of founder time or $15,000+ to external consultants. Startups were either skipping validation entirely (and failing) or burning their runway before writing a line of code.
                        </p>

                        <h2>Our Solution</h2>
                        <p>
                            We built an orchestra of autonomous AI agents—a 24/7 strategy team ready to deploy the moment you have an idea. Instead of acting as a wrapper around an LLM, Emotix simulates an entire product team: researchers hunting for competitors, an AutoPO structuring the PRD, and a QA agent auditing the strategy.
                        </p>

                        <blockquote style={{
                            borderLeft: '4px solid var(--accent)',
                            paddingLeft: 'var(--space-6)',
                            margin: 'var(--space-8) 0',
                            fontStyle: 'italic',
                            color: 'var(--ink)'
                        }}>
                            "The most expensive mistake a startup can make is building something nobody wants efficiently."
                        </blockquote>

                        <h2>Our Mission</h2>
                        <p>
                            To democratize world-class product strategy. We believe that a lone founder in a coffee shop should have access to the same rigorous market research and structured product briefs as a Series C tech giant.
                        </p>
                    </div>

                </div>
            </main>

            <Footer />
        </div>
    );
}
