import { Navigation } from '@/components/Navigation';
import { Footer } from '@/components/Footer';
import styles from '@/styles/interior.module.css';

export default function DocsPage() {
    const sections = [
        {
            title: 'Getting Started',
            links: ['Quickstart Guide', 'Understanding Your First Session', 'Inviting Your Team']
        },
        {
            title: 'Core Concepts',
            links: ['The Orchestrator Model', 'How TAM/SAM/SOM is Calculated', 'Persona Generation Logic']
        },
        {
            title: 'Integrations',
            links: ['Figma Export', 'Jira Issue Sync', 'Slack Notifications']
        },
        {
            title: 'Security & Privacy',
            links: ['Data Retention Policies', 'SOC2 Compliance', 'Zero-Training Guarantee']
        }
    ];

    return (
        <div className={styles.main}>
            <Navigation />

            <header className={styles.hero}>
                <div className={styles.container}>
                    <h1 className={styles.title}>Documentation.</h1>
                    <p className={styles.subtitle}>
                        Learn how to maximize the value of your AI Strategy Team. From basic usage to enterprise integrations.
                    </p>
                </div>
            </header>

            <main className={styles.content}>
                <div className={styles.container}>

                    <div className={styles.grid}>
                        {sections.map((section, i) => (
                            <div key={i} className={styles.card}>
                                <h3 className={styles.cardTitle}>{section.title}</h3>
                                <ul style={{ listStyle: 'none', padding: 0, marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                    {section.links.map((link, j) => (
                                        <li key={j}>
                                            <a href="#" className={styles.cardText} style={{ color: 'var(--ink)', textDecoration: 'none' }}>
                                                {link}
                                            </a>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>

                </div>
            </main>

            <Footer />
        </div>
    );
}
