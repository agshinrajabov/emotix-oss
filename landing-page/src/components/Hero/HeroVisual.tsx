'use client';

import { useRef, useState, useEffect } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import styles from './HeroVisual.module.css';

function IconBarChart() {
    return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="18" y1="20" x2="18" y2="10" />
            <line x1="12" y1="20" x2="12" y2="4" />
            <line x1="6" y1="20" x2="6" y2="14" />
            <line x1="2" y1="20" x2="22" y2="20" />
        </svg>
    );
}

function IconFileText() {
    return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
        </svg>
    );
}

function IconCode() {
    return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="16 18 22 12 16 6" />
            <polyline points="8 6 2 12 8 18" />
        </svg>
    );
}

function IconLayout() {
    return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
            <line x1="3" y1="9" x2="21" y2="9" />
            <line x1="9" y1="21" x2="9" y2="9" />
        </svg>
    );
}

type IconComponent = () => JSX.Element;

interface Scenario {
    prompt: string;
    agentName: string;
    agentAction: string;
    CardIcon: IconComponent;
    cardTitle: string;
    rows: { label: string; value: string }[];
    footer: string;
}

const SCENARIOS: Scenario[] = [
    {
        prompt: "A mobile app that helps busy parents meal plan for the week based on what's in their fridge.",
        agentName: 'Market Researcher',
        agentAction: 'Analyzing competitors',
        CardIcon: IconBarChart,
        cardTitle: 'Competitor Analysis',
        rows: [
            { label: 'Mealime', value: '4.8★ · 2M+ users' },
            { label: 'Paprika', value: '4.6★ · 1M+ users' },
            { label: 'Yummly', value: '4.5★ · 5M+ users' },
        ],
        footer: '3 more competitors found',
    },
    {
        prompt: 'A B2B SaaS tool that automates invoice reconciliation for small accounting firms.',
        agentName: 'Product Strategist',
        agentAction: 'Building product brief',
        CardIcon: IconFileText,
        cardTitle: 'Product Brief',
        rows: [
            { label: 'Core feature', value: 'Auto-reconcile' },
            { label: 'Target user', value: 'SMB accountants' },
            { label: 'Pricing', value: '$49 / month' },
        ],
        footer: '8 key insights generated',
    },
    {
        prompt: 'A marketplace connecting local farmers with urban restaurants for same-day produce delivery.',
        agentName: 'Senior Developer',
        agentAction: 'Scoping the tech stack',
        CardIcon: IconCode,
        cardTitle: 'Tech Stack',
        rows: [
            { label: 'Frontend', value: 'Next.js + TypeScript' },
            { label: 'Backend', value: 'Node.js + PostgreSQL' },
            { label: 'Infra', value: 'Vercel + Supabase' },
        ],
        footer: '6-week MVP build estimated',
    },
    {
        prompt: 'An AI tool that writes investor-ready pitch decks for solo founders in minutes.',
        agentName: 'Product Designer',
        agentAction: 'Mapping user flows',
        CardIcon: IconLayout,
        cardTitle: 'Core User Flows',
        rows: [
            { label: 'Onboarding', value: '3-step guided setup' },
            { label: 'Key action', value: 'Idea → brief in 1 click' },
            { label: 'Paywall', value: 'After first deliverable' },
        ],
        footer: '5 screens wireframed',
    },
];

export function HeroVisual() {
    const containerRef = useRef<HTMLDivElement>(null);
    const prefersReducedMotion = useReducedMotion();
    const [index, setIndex] = useState(0);
    const [visible, setVisible] = useState(true);

    const scenario = SCENARIOS[index];

    useEffect(() => {
        if (prefersReducedMotion) return;
        const interval = setInterval(() => {
            setVisible(false);
            setTimeout(() => {
                setIndex((i) => (i + 1) % SCENARIOS.length);
                setVisible(true);
            }, 400);
        }, 4000);
        return () => clearInterval(interval);
    }, [prefersReducedMotion]);

    useGSAP(() => {
        if (prefersReducedMotion) return;

        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

        tl.from(`.${styles.userBubble}`, { opacity: 0, y: 20, duration: 0.6 })
          .from(`.${styles.agentStatus}`, { opacity: 0, y: 15, duration: 0.5 }, '-=0.2')
          .from(`.${styles.resultCard}`, { opacity: 0, y: 20, scale: 0.95, duration: 0.6 }, '-=0.2')
          .set(
              [`.${styles.userBubble}`, `.${styles.agentStatus}`, `.${styles.resultCard}`],
              { clearProps: 'all' },
          );

        gsap.to(`.${styles.dot}`, {
            y: -4,
            duration: 0.4,
            stagger: { each: 0.15, repeat: -1, yoyo: true },
            ease: 'sine.inOut',
        });
    }, { scope: containerRef });

    return (
        <div className={styles.visualContainer} ref={containerRef}>
            <div className={styles.chatWindow}>
                <div className={`${styles.scenarioContent} ${visible ? styles.scenarioVisible : styles.scenarioHidden}`}>
                    {/* User message */}
                    <div className={styles.userBubble}>
                        <span className={styles.bubbleText}>{scenario.prompt}</span>
                    </div>

                    {/* Agent status */}
                    <div className={styles.agentStatus}>
                        <div className={styles.agentAvatar}>
                            <span className={styles.agentIcon}>&#x2726;</span>
                        </div>
                        <div className={styles.agentInfo}>
                            <span className={styles.agentName}>{scenario.agentName}</span>
                            <span className={styles.agentAction}>
                                {scenario.agentAction}
                                <span className={styles.dots}>
                                    <span className={styles.dot} />
                                    <span className={styles.dot} />
                                    <span className={styles.dot} />
                                </span>
                            </span>
                        </div>
                    </div>

                    {/* Result card */}
                    <div className={styles.resultCard}>
                        <div className={styles.cardHeader}>
                            <span className={styles.cardIcon}><scenario.CardIcon /></span>
                            <span className={styles.cardTitle}>{scenario.cardTitle}</span>
                        </div>
                        <div className={styles.cardBody}>
                            {scenario.rows.map((row, i) => (
                                <div key={i} className={styles.cardRow}>
                                    <span className={styles.cardLabel}>{row.label}</span>
                                    <span className={styles.cardValue}>{row.value}</span>
                                </div>
                            ))}
                        </div>
                        <div className={styles.cardFooter}>{scenario.footer}</div>
                    </div>
                </div>
            </div>
        </div>
    );
}
