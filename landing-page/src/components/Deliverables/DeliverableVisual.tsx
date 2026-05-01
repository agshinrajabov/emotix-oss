'use client';

import { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import styles from './DeliverableVisual.module.css';

interface Props {
    id: string;
    isHovered: boolean;
}

export function DeliverableVisual({ id, isHovered }: Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    const tlRef = useRef<gsap.core.Timeline>();
    const prefersReducedMotion = useReducedMotion();

    useGSAP(() => {
        if (prefersReducedMotion) return;

        const tl = gsap.timeline({ paused: true });
        tlRef.current = tl;

        const ctx = gsap.context(() => {
            switch (id) {
                case 'market-research':
                    // Animating bars up and down
                    tl.to('.bar1', { height: 40, y: -40, duration: 1.5, repeat: -1, yoyo: true, ease: 'sine.inOut' }, 0);
                    tl.to('.bar2', { height: 60, y: -60, duration: 2, repeat: -1, yoyo: true, ease: 'sine.inOut' }, 0.2);
                    tl.to('.bar3', { height: 30, y: -30, duration: 1.2, repeat: -1, yoyo: true, ease: 'sine.inOut' }, 0.4);
                    break;

                case 'competitor-analysis':
                    // Orbiting dots
                    tl.to('.matrixDot1', { rotation: 360, transformOrigin: '50px 50px', duration: 4, repeat: -1, ease: 'none' }, 0);
                    tl.to('.matrixDot2', { rotation: -360, transformOrigin: '50px 50px', duration: 5, repeat: -1, ease: 'none' }, 0);
                    break;

                case 'user-personas':
                    // Pulsing avatar
                    tl.to('.personaAvatar', { scale: 1.1, opacity: 0.8, duration: 2, repeat: -1, yoyo: true, ease: 'sine.inOut', transformOrigin: 'center' }, 0);
                    tl.fromTo('.personaLine',
                        { scaleX: 0, opacity: 0 },
                        { scaleX: 1, opacity: 1, duration: 1.5, stagger: 0.2, repeat: -1, yoyo: true, ease: 'power2.inOut', transformOrigin: 'left center' }, 0
                    );
                    break;

                case 'journey-maps':
                    // Drawing path and lighting nodes
                    tl.fromTo('.journeyPath',
                        { strokeDasharray: 200, strokeDashoffset: 200 },
                        { strokeDashoffset: 0, duration: 3, repeat: -1, ease: 'power1.inOut', yoyo: true }, 0
                    );
                    tl.to('.journeyNode', { scale: 1.3, duration: 0.5, stagger: 0.5, repeat: -1, yoyo: true, transformOrigin: 'center' }, 0);
                    break;

                case 'product-brief':
                    // Stacking blocks
                    tl.fromTo('.briefBlock',
                        { y: -10, opacity: 0 },
                        { y: 0, opacity: 1, duration: 1, stagger: 0.3, repeat: -1, yoyo: true, ease: 'power2.out' }, 0
                    );
                    break;

                case 'gtm-strategy':
                    // Pulsing target rings and moving arrow
                    tl.to('.gtmTarget', { scale: 1.2, opacity: 0.3, duration: 2, stagger: 0.2, repeat: -1, yoyo: true, transformOrigin: 'center' }, 0);
                    tl.to('.gtmArrow', { x: 15, y: -15, duration: 1.5, repeat: -1, yoyo: true, ease: 'power2.inOut' }, 0);
                    break;
            }
        }, containerRef);

        return () => ctx.revert();
    }, [id, prefersReducedMotion]);

    useEffect(() => {
        if (isHovered) {
            tlRef.current?.play();
        } else {
            tlRef.current?.pause();
        }
    }, [isHovered]);

    const renderContent = () => {
        switch (id) {
            case 'market-research':
                return (
                    <svg viewBox="0 0 100 100" className={styles.svg}>
                        <rect x="20" y="80" width="15" height="10" rx="2" className={`${styles.stoneFill} bar1`} />
                        <rect x="45" y="80" width="15" height="10" rx="2" className={`${styles.accentFill} bar2`} />
                        <rect x="70" y="80" width="15" height="10" rx="2" className={`${styles.stoneFill} bar3`} />
                        <path d="M 20 80 L 100 80" className={styles.whisperStroke} />
                    </svg>
                );
            case 'competitor-analysis':
                return (
                    <svg viewBox="0 0 100 100" className={styles.svg}>
                        <line x1="50" y1="10" x2="50" y2="90" className={styles.whisperStroke} />
                        <line x1="10" y1="50" x2="90" y2="50" className={styles.whisperStroke} />
                        <circle cx="30" cy="30" r="8" className={`${styles.stoneFill} matrixDot1`} />
                        <circle cx="70" cy="70" r="10" className={`${styles.accentFill} matrixDot2`} />
                    </svg>
                );
            case 'user-personas':
                return (
                    <svg viewBox="0 0 100 100" className={styles.svg}>
                        <circle cx="30" cy="40" r="15" className={`${styles.accentStroke} personaAvatar`} />
                        <circle cx="30" cy="35" r="6" className={styles.accentFill} />
                        <path d="M 18 50 C 18 40, 42 40, 42 50" className={`${styles.accentStroke} personaAvatar`} />
                        <rect x="55" y="30" width="35" height="4" rx="2" className={`${styles.stoneFill} personaLine`} />
                        <rect x="55" y="42" width="25" height="4" rx="2" className={`${styles.stoneFill} personaLine`} />
                        <rect x="55" y="54" width="30" height="4" rx="2" className={`${styles.stoneFill} personaLine`} />
                    </svg>
                );
            case 'journey-maps':
                return (
                    <svg viewBox="0 0 100 100" className={styles.svg}>
                        <path d="M 10 50 C 30 20, 50 80, 90 50" className={`${styles.stoneStroke} journeyPath`} />
                        <circle cx="10" cy="50" r="5" className={`${styles.stoneFill} journeyNode`} />
                        <circle cx="40" cy="35" r="5" className={`${styles.accentFill} journeyNode`} />
                        <circle cx="65" cy="65" r="5" className={`${styles.accentFill} journeyNode`} />
                        <circle cx="90" cy="50" r="5" className={`${styles.stoneFill} journeyNode`} />
                    </svg>
                );
            case 'product-brief':
                return (
                    <svg viewBox="0 0 100 100" className={styles.svg}>
                        <rect x="25" y="20" width="50" height="15" rx="3" className={`${styles.accentFill} briefBlock`} />
                        <rect x="25" y="42" width="50" height="15" rx="3" className={`${styles.stoneFill} briefBlock`} />
                        <rect x="25" y="64" width="35" height="15" rx="3" className={`${styles.stoneFill} briefBlock`} />
                    </svg>
                );
            case 'gtm-strategy':
                return (
                    <svg viewBox="0 0 100 100" className={styles.svg}>
                        <circle cx="35" cy="65" r="25" className={`${styles.whisperStroke} gtmTarget`} />
                        <circle cx="35" cy="65" r="15" className={`${styles.stoneStroke} gtmTarget`} />
                        <circle cx="35" cy="65" r="5" className={`${styles.accentFill} gtmTarget`} />
                        <path d="M 20 80 L 60 40 L 50 40 M 60 40 L 60 50" className={`${styles.accentStroke} gtmArrow`} />
                    </svg>
                );
            default:
                return <span className={styles.previewIcon}>◈</span>;
        }
    };

    return (
        <div className={styles.container} ref={containerRef}>
            {renderContent()}
        </div>
    );
}
