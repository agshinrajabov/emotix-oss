import { Navigation } from '@/components/Navigation';
import { Footer } from '@/components/Footer';
import { Button } from '@/components/shared/Button';
import styles from '@/styles/interior.module.css';

export default function ContactPage() {
    return (
        <div className={styles.main}>
            <Navigation />

            <header className={styles.hero}>
                <div className={styles.container}>
                    <h1 className={styles.title}>Get in touch.</h1>
                    <p className={styles.subtitle}>
                        Whether you need enterprise volume quotas, partnership information, or technical support, we're here to help.
                    </p>
                </div>
            </header>

            <main className={styles.content}>
                <div className={styles.container}>

                    <div className={styles.grid} style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', alignItems: 'start' }}>

                        {/* Left Column: Contact Info & Address */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                            <div className={styles.card}>
                                <h3 className={styles.cardTitle}>Sales & Enterprise</h3>
                                <p className={styles.cardText} style={{ marginBottom: '1.5rem' }}>
                                    Discuss custom orchestration limits, API integrations, and invoice billing.
                                </p>
                                <a href="mailto:agshin@emotix.co" style={{ color: 'var(--accent)', fontWeight: 500, textDecoration: 'none' }}>
                                    agshin@emotix.co
                                </a>
                            </div>

                            <div className={styles.card}>
                                <h3 className={styles.cardTitle}>Global Headquarters</h3>
                                <p className={styles.cardText} style={{ marginBottom: '1.5rem', lineHeight: '1.6' }}>
                                    PxHurts OÜ<br />
                                    Tööstuse 77-38<br />
                                    10416 Harju, Estonia
                                </p>
                            </div>
                        </div>

                        {/* Right Column: Web3Form */}
                        <div className={styles.card} style={{ padding: '2rem' }}>
                            <h3 className={styles.cardTitle} style={{ marginBottom: '1.5rem', fontSize: '1.5rem' }}>Send us a message</h3>
                            <form action="https://api.web3forms.com/submit" method="POST">
                                {/* Replace with your actual Web3Forms Access Key */}
                                <input type="hidden" name="access_key" value="YOUR_ACCESS_KEY_HERE" />

                                {/* Optional: Redirect after successful submission */}
                                <input type="hidden" name="redirect" value="https://web3forms.com/success" />

                                <div className={styles.formGroup}>
                                    <label htmlFor="name" className={styles.label}>Full Name</label>
                                    <input type="text" id="name" name="name" className={styles.input} required placeholder="Jane Doe" />
                                </div>

                                <div className={styles.formGroup}>
                                    <label htmlFor="email" className={styles.label}>Work Email</label>
                                    <input type="email" id="email" name="email" className={styles.input} required placeholder="jane@company.com" />
                                </div>

                                <div className={styles.formGroup}>
                                    <label htmlFor="subject" className={styles.label}>Subject</label>
                                    <input type="text" id="subject" name="subject" className={styles.input} required placeholder="How can we help?" />
                                </div>

                                <div className={styles.formGroup}>
                                    <label htmlFor="message" className={styles.label}>Message</label>
                                    <textarea id="message" name="message" className={styles.textarea} required placeholder="Tell us about your project..."></textarea>
                                </div>

                                <button type="submit" style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    whiteSpace: 'nowrap',
                                    borderRadius: 'var(--radius-full)',
                                    fontSize: 'var(--text-sm)',
                                    fontWeight: 'var(--font-medium)',
                                    transition: 'all var(--duration-fast) var(--ease-out)',
                                    backgroundColor: 'var(--ink)',
                                    color: 'var(--paper)',
                                    padding: '0 var(--space-6)',
                                    height: '44px',
                                    width: '100%',
                                    border: 'none',
                                    cursor: 'pointer'
                                }}>
                                    Submit Message
                                </button>
                            </form>
                        </div>

                    </div>

                </div>
            </main>

            <Footer />
        </div>
    );
}
