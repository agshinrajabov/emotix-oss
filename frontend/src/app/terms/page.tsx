'use client';

import React from 'react';
import { MinimalHeader } from '@/components/layout/MinimalHeader';

export default function TermsPage() {
    return (
        <div style={{
            minHeight: '100vh',
            backgroundColor: '#ffffff',
            fontFamily: 'Inter, sans-serif',
        }}>
            <MinimalHeader />

            <main style={{
                maxWidth: '800px',
                margin: '0 auto',
                padding: '120px 24px 64px',
                color: '#111827',
            }}>
                <h1 style={{
                    fontSize: '48px',
                    fontWeight: 800,
                    letterSpacing: '-1.5px',
                    marginBottom: '48px',
                    lineHeight: '1.1',
                }}>
                    Terms of Service
                </h1>

                <p style={{
                    fontSize: '16px',
                    lineHeight: '28px',
                    color: '#6B7280',
                    marginBottom: '48px',
                }}>
                    Last updated: January 6, 2026
                </p>

                <div className="prose" style={{ lineHeight: '28px', maxWidth: 'none' }}>
                    <section style={{ marginBottom: '40px' }}>
                        <h2 style={{ fontSize: '24px', fontWeight: 600, marginBottom: '16px', letterSpacing: '-0.5px' }}>1. Introduction</h2>
                        <p style={{ color: '#4B5563', marginBottom: '16px' }}>
                            Welcome to Emotix ("we," "our," or "us"). By accessing or using our website, services, and AI team platform (collectively, the "Services"), you agree to be bound by these Terms of Service ("Terms"). If you do not agree to these Terms, please do not access or use our Services.
                        </p>
                    </section>

                    <section style={{ marginBottom: '40px' }}>
                        <h2 style={{ fontSize: '24px', fontWeight: 600, marginBottom: '16px', letterSpacing: '-0.5px' }}>2. Account Terms</h2>
                        <p style={{ color: '#4B5563', marginBottom: '16px' }}>
                            To access certain features of our Services, you may be required to register for an account. By registering, you agree to:
                        </p>
                        <ul style={{ listStyleType: 'disc', paddingLeft: '24px', color: '#4B5563', marginBottom: '16px' }}>
                            <li style={{ marginBottom: '8px' }}>Provide accurate, current, and complete information during the registration process.</li>
                            <li style={{ marginBottom: '8px' }}>Maintain the security of your password and accept all risks of unauthorized access to your account.</li>
                            <li style={{ marginBottom: '8px' }}>Notify us immediately if you discover or suspect any security breaches related to your account.</li>
                            <li style={{ marginBottom: '8px' }}>Be at least 18 years of age or older to use our Services.</li>
                        </ul>
                    </section>

                    <section style={{ marginBottom: '40px' }}>
                        <h2 style={{ fontSize: '24px', fontWeight: 600, marginBottom: '16px', letterSpacing: '-0.5px' }}>3. Service Usage & AI Agents</h2>
                        <p style={{ color: '#4B5563', marginBottom: '16px' }}>
                            Our Services enable you to create, configure, and interact with AI agents to generate content, analyze data, and perform tasks ("Output").
                        </p>
                        <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '12px', color: '#374151' }}>3.1 Input and Output</h3>
                        <p style={{ color: '#4B5563', marginBottom: '16px' }}>
                            You represent and warrant that you have all necessary rights to the content you upload or input into the Services ("Input"). As between you and Emotix, and to the extent permitted by applicable law, you own all right, title, and interest in and to your Input and the resulting Output.
                        </p>
                        <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '12px', color: '#374151' }}>3.2 Accuracy of AI Output</h3>
                        <p style={{ color: '#4B5563', marginBottom: '16px' }}>
                            Artificial intelligence and machine learning are rapidly evolving fields of study. Given the probabilistic nature of machine learning, use of our Services may in some situations result in incorrect Output that does not accurately reflect real people, places, or facts. You should evaluate the accuracy of any Output as appropriate for your use case, including by using human review.
                        </p>
                    </section>

                    <section style={{ marginBottom: '40px' }}>
                        <h2 style={{ fontSize: '24px', fontWeight: 600, marginBottom: '16px', letterSpacing: '-0.5px' }}>4. Intellectual Property Rights</h2>
                        <p style={{ color: '#4B5563', marginBottom: '16px' }}>
                            The Services, including but not limited to the Emotix platform code, design, logos, and improved algorithms (excluding your specific Input and Output), are the exclusive property of Emotix and its licensors. You are granted a limited, non-exclusive, non-transferable license to use the Services for your internal business purposes.
                        </p>
                    </section>

                    <section style={{ marginBottom: '40px' }}>
                        <h2 style={{ fontSize: '24px', fontWeight: 600, marginBottom: '16px', letterSpacing: '-0.5px' }}>5. Payment and Subscription</h2>
                        <p style={{ color: '#4B5563', marginBottom: '16px' }}>
                            Certain aspects of the Services may be provided for a fee or other charge. If you elect to use paid aspects of the Services, you agree to the applicable pricing and payment terms. We may change our prices at any time, but we will provide you with reasonable notice of any such price changes.
                        </p>
                    </section>

                    <section style={{ marginBottom: '40px' }}>
                        <h2 style={{ fontSize: '24px', fontWeight: 600, marginBottom: '16px', letterSpacing: '-0.5px' }}>6. Prohibited Activities</h2>
                        <p style={{ color: '#4B5563', marginBottom: '16px' }}>
                            You agree not to use the Services to:
                        </p>
                        <ul style={{ listStyleType: 'disc', paddingLeft: '24px', color: '#4B5563', marginBottom: '16px' }}>
                            <li style={{ marginBottom: '8px' }}>Generate content that is illegal, harmful, threatening, abusive, harassment, tortious, defamatory, vulgar, obscene, libelous, invasive of another's privacy, hateful, or racially, ethnically or otherwise objectionable.</li>
                            <li style={{ marginBottom: '8px' }}>Reverse engineer, decompile, or dismantle any aspect of the Services.</li>
                            <li style={{ marginBottom: '8px' }}>Use the Services to develop a competing product or service.</li>
                        </ul>
                    </section>

                    <section style={{ marginBottom: '40px' }}>
                        <h2 style={{ fontSize: '24px', fontWeight: 600, marginBottom: '16px', letterSpacing: '-0.5px' }}>7. Disclaimer of Warranties</h2>
                        <p style={{ color: '#4B5563', marginBottom: '16px' }}>
                            YOUR USE OF THE SERVICE IS AT YOUR SOLE RISK. THE SERVICE IS PROVIDED ON AN "AS IS" AND "AS AVAILABLE" BASIS. EMOTIX EXPRESSLY DISCLAIMS ALL WARRANTIES OF ANY KIND, WHETHER EXPRESS, IMPLIED OR STATUTORY.
                        </p>
                    </section>

                    <section style={{ marginBottom: '40px' }}>
                        <h2 style={{ fontSize: '24px', fontWeight: 600, marginBottom: '16px', letterSpacing: '-0.5px' }}>8. Limitation of Liability</h2>
                        <p style={{ color: '#4B5563', marginBottom: '16px' }}>
                            IN NO EVENT SHALL EMOTIX BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL OR PUNITIVE DAMAGES, INCLUDING WITHOUT LIMITATION, LOSS OF PROFITS, DATA, USE, GOODWILL, OR OTHER INTANGIBLE LOSSES, RESULTING FROM YOUR ACCESS TO OR USE OF OR INABILITY TO ACCESS OR USE THE SERVICE.
                        </p>
                    </section>

                    <section style={{ marginBottom: '40px' }}>
                        <h2 style={{ fontSize: '24px', fontWeight: 600, marginBottom: '16px', letterSpacing: '-0.5px' }}>9. Changes to Terms</h2>
                        <p style={{ color: '#4B5563', marginBottom: '16px' }}>
                            We reserve the right to modify or replace these Terms at any time. If a revision is material, we will provide at least 30 days' notice prior to any new terms taking effect. What constitutes a material change will be determined at our sole discretion.
                        </p>
                    </section>

                    <section style={{ marginBottom: '40px' }}>
                        <h2 style={{ fontSize: '24px', fontWeight: 600, marginBottom: '16px', letterSpacing: '-0.5px' }}>10. Contact Us</h2>
                        <p style={{ color: '#4B5563', marginBottom: '16px' }}>
                            If you have any questions about these Terms, please contact us at:
                        </p>
                        <a href="mailto:agshin@emotix.co" style={{ color: '#6172f3', fontWeight: 500, textDecoration: 'none' }}>
                            agshin@emotix.co
                        </a>
                    </section>
                </div>
            </main>
        </div>
    );
}
