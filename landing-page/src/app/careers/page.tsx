import { Navigation } from '@/components/Navigation';
import { Footer } from '@/components/Footer';
import { Button } from '@/components/shared/Button';
import styles from '@/styles/interior.module.css';

export default function CareersPage() {
    const openRoles = [
        {
            title: 'Senior AI Engineer',
            team: 'Agent Orchestration',
            location: 'Remote · AMER',
        },
        {
            title: 'Product Engineer',
            team: 'Frontend',
            location: 'Remote · Global',
        },
        {
            title: 'Founding Product Manager',
            team: 'Product',
            location: 'Hybrid · San Francisco',
        }
    ];

    return (
        <div className={styles.main}>
            <Navigation />

            <header className={styles.hero}>
                <div className={styles.container}>
                    <h1 className={styles.title}>Build the AI Strategy Partner.</h1>
                    <p className={styles.subtitle}>
                        Join the small, rigorous team automating the highest-leverage work in technology: figuring out what to build.
                    </p>
                </div>
            </header>

            <main className={styles.content}>
                <div className={styles.container}>

                    <div className={styles.grid}>
                        {openRoles.map((role, i) => (
                            <div key={i} className={styles.card} style={{ display: 'flex', flexDirection: 'column' }}>
                                <div style={{ fontSize: '0.875rem', color: 'var(--accent)', fontWeight: 500, marginBottom: '0.5rem' }}>
                                    {role.team}
                                </div>
                                <h3 className={styles.cardTitle}>{role.title}</h3>
                                <div style={{ fontSize: '0.875rem', color: 'var(--stone)', marginTop: 'auto', paddingTop: '1.5rem' }}>
                                    {role.location}
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className={styles.prose} style={{ marginTop: '6rem' }}>
                        <h2>How We Work</h2>
                        <ul>
                            <li><strong>Default to action</strong>. We ship daily and rely on our own internal agents to help us spec out new features.</li>
                            <li><strong>Asynchronous first</strong>. Meetings are a last resort. Written, structured communication is our norm.</li>
                            <li><strong>High agency</strong>. You are expected to identify problems in the agent architecture and propose solutions.</li>
                        </ul>
                    </div>

                </div>
            </main>

            <Footer />
        </div>
    );
}
