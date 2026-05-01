import { Navigation } from '@/components/Navigation';
import { Footer } from '@/components/Footer';
import { Button } from '@/components/shared/Button';
import styles from '@/styles/interior.module.css';
import Link from 'next/link';

export default function NotFound() {
    return (
        <div className={styles.main}>
            <Navigation />

            <header className={styles.hero} style={{ minHeight: '60vh', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div className={styles.container} style={{ textAlign: 'center' }}>
                    <h1 className={styles.title} style={{ fontSize: 'clamp(5rem, 12vw, 10rem)', marginBottom: '1rem', color: 'var(--stone)' }}>
                        404
                    </h1>
                    <h2 className={styles.title} style={{ fontSize: 'clamp(2rem, 4vw, 3rem)' }}>
                        Page not found.
                    </h2>
                    <p className={styles.subtitle} style={{ margin: '0 auto 2.5rem' }}>
                        The page you are looking for doesn't exist or has been moved.
                    </p>

                    <Button href="/" variant="primary" size="lg">
                        Return Home
                    </Button>
                </div>
            </header>

            <Footer />
        </div>
    );
}
