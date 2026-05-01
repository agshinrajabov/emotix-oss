'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Sparkles } from 'lucide-react';

export interface GuideStep {
    targetId: string;
    title: string;
    body: string;
    position?: 'top' | 'bottom' | 'left' | 'right';
}

export const OFFICE_GUIDE_STEPS: GuideStep[] = [
    {
        targetId: 'office-agent-team',
        title: 'Meet your AI team',
        body: 'These are the agents working on your project. Each one has a specialty — tap any agent to customize their name or role.',
        position: 'right',
    },
    {
        targetId: 'office-task-board',
        title: 'Your project at a glance',
        body: 'This canvas shows how tasks flow between your agents. Everything updates in real time as work gets done.',
        position: 'bottom',
    },
    {
        targetId: 'office-deliverables-btn',
        title: 'All your outputs, one click away',
        body: 'Reports, wireframes, designs — everything your agents create lands here. You can preview, export, or share.',
        position: 'bottom',
    },
    {
        targetId: 'office-workspace-nav',
        title: "There's more to explore",
        body: 'Chat directly with agents, check analytics, review memory, or connect your favorite tools.',
        position: 'right',
    },
    {
        targetId: 'office-command-center-btn',
        title: 'Mission control',
        body: "Get a bird's-eye view of your project's health, spot gaps, and let AI suggest what to do next.",
        position: 'bottom',
    },
];

const STORAGE_KEY = 'emotix-office-guide-seen';
const CARD_WIDTH = 320;
const RING_PAD = 8;
const CARD_GAP = 16;

const easeOutExpo = [0.16, 1, 0.3, 1] as const;

const CARD_HEIGHT_ESTIMATE = 220; // conservative estimate for viewport clamping
const EDGE_MARGIN = 12;

/** Clamp a top value so the card stays inside the viewport */
function clampTop(top: number): number {
    return Math.max(EDGE_MARGIN, Math.min(top, window.innerHeight - CARD_HEIGHT_ESTIMATE - EDGE_MARGIN));
}

/** Clamp a left value so the card stays inside the viewport */
function clampLeft(left: number): number {
    return Math.max(EDGE_MARGIN, Math.min(left, window.innerWidth - CARD_WIDTH - EDGE_MARGIN));
}

function computeCardPosition(
    targetRect: DOMRect,
    position: 'top' | 'bottom' | 'left' | 'right',
): React.CSSProperties {
    const style: React.CSSProperties = {
        position: 'fixed',
        width: CARD_WIDTH,
        zIndex: 10001,
    };

    const gap = RING_PAD + CARD_GAP;
    const centerX = targetRect.left + targetRect.width / 2 - CARD_WIDTH / 2;
    const centerY = targetRect.top + targetRect.height / 2 - CARD_HEIGHT_ESTIMATE / 2;

    switch (position) {
        case 'bottom': {
            const top = targetRect.bottom + gap;
            if (top + CARD_HEIGHT_ESTIMATE < window.innerHeight - EDGE_MARGIN) {
                style.top = top;
                style.left = clampLeft(centerX);
            } else {
                // Flip to top
                style.top = clampTop(targetRect.top - gap - CARD_HEIGHT_ESTIMATE);
                style.left = clampLeft(centerX);
            }
            break;
        }
        case 'top': {
            const top = targetRect.top - gap - CARD_HEIGHT_ESTIMATE;
            if (top > EDGE_MARGIN) {
                style.top = top;
                style.left = clampLeft(centerX);
            } else {
                // Flip to bottom
                style.top = clampTop(targetRect.bottom + gap);
                style.left = clampLeft(centerX);
            }
            break;
        }
        case 'right': {
            const left = targetRect.right + gap;
            if (left + CARD_WIDTH < window.innerWidth - EDGE_MARGIN) {
                style.left = left;
                style.top = clampTop(centerY);
            } else {
                // Flip: try left, then bottom
                const leftAlt = targetRect.left - gap - CARD_WIDTH;
                if (leftAlt > EDGE_MARGIN) {
                    style.left = leftAlt;
                    style.top = clampTop(centerY);
                } else {
                    style.top = clampTop(targetRect.bottom + gap);
                    style.left = clampLeft(centerX);
                }
            }
            break;
        }
        case 'left': {
            const left = targetRect.left - gap - CARD_WIDTH;
            if (left > EDGE_MARGIN) {
                style.left = left;
                style.top = clampTop(centerY);
            } else {
                // Flip: try right, then bottom
                const rightAlt = targetRect.right + gap;
                if (rightAlt + CARD_WIDTH < window.innerWidth - EDGE_MARGIN) {
                    style.left = rightAlt;
                    style.top = clampTop(centerY);
                } else {
                    style.top = clampTop(targetRect.bottom + gap);
                    style.left = clampLeft(centerX);
                }
            }
            break;
        }
    }

    return style;
}

export function OfficeWelcomeGuide() {
    const [currentStep, setCurrentStep] = useState(0);
    const [isVisible, setIsVisible] = useState(false);
    const [targetRect, setTargetRect] = useState<DOMRect | null>(null);

    // Check localStorage and media query on mount
    useEffect(() => {
        // Hide on mobile
        if (window.innerWidth < 768) return;

        const seen = localStorage.getItem(STORAGE_KEY);
        if (seen) return;

        // Delay to let page render
        const timer = setTimeout(() => {
            const target = document.getElementById(OFFICE_GUIDE_STEPS[0].targetId);
            if (target) {
                localStorage.setItem(STORAGE_KEY, 'true');
                setIsVisible(true);
            }
        }, 1200);

        return () => clearTimeout(timer);
    }, []);

    // Update target rect when step changes or on resize
    const updateRect = useCallback(() => {
        if (!isVisible) return;
        const step = OFFICE_GUIDE_STEPS[currentStep];
        if (!step) return;

        const target = document.getElementById(step.targetId);
        if (target) {
            setTargetRect(target.getBoundingClientRect());
        }
    }, [currentStep, isVisible]);

    useEffect(() => {
        updateRect();
        window.addEventListener('resize', updateRect);
        window.addEventListener('scroll', updateRect, true);
        return () => {
            window.removeEventListener('resize', updateRect);
            window.removeEventListener('scroll', updateRect, true);
        };
    }, [updateRect]);

    const dismiss = useCallback(() => {
        localStorage.setItem(STORAGE_KEY, 'true');
        setIsVisible(false);
    }, []);

    const advance = useCallback(() => {
        if (currentStep < OFFICE_GUIDE_STEPS.length - 1) {
            setCurrentStep((s) => s + 1);
        } else {
            dismiss();
        }
    }, [currentStep, dismiss]);

    if (!isVisible || !targetRect) return null;

    const step = OFFICE_GUIDE_STEPS[currentStep];
    const isLast = currentStep === OFFICE_GUIDE_STEPS.length - 1;
    const cardStyle = computeCardPosition(targetRect, step.position || 'bottom');

    return (
        <>
            {/* Highlight ring — no overlay, page stays interactive */}
            <div
                style={{
                    position: 'fixed',
                    left: targetRect.left - RING_PAD,
                    top: targetRect.top - RING_PAD,
                    width: targetRect.width + RING_PAD * 2,
                    height: Math.min(targetRect.height + RING_PAD * 2, window.innerHeight - targetRect.top + RING_PAD),
                    border: '2px solid var(--accent)',
                    borderRadius: 'var(--radius-lg)',
                    boxShadow: '0 0 0 4px var(--accent-dim, rgba(97, 114, 243, 0.15))',
                    pointerEvents: 'none',
                    zIndex: 10000,
                    transition: 'all 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
                }}
            />

            {/* Hint card */}
            <AnimatePresence mode="wait">
                <motion.div
                    key={currentStep}
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.35, ease: easeOutExpo as unknown as number[] }}
                    style={{
                        ...cardStyle,
                        backgroundColor: 'var(--paper)',
                        borderRadius: 'var(--radius-lg)',
                        boxShadow: 'var(--shadow-lg)',
                        padding: 20,
                    }}
                >
                    {/* Header row */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Sparkles size={16} style={{ color: 'var(--accent)' }} />
                            <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--stone)' }}>
                                {currentStep + 1} of {OFFICE_GUIDE_STEPS.length}
                            </span>
                        </div>
                        <button
                            onClick={dismiss}
                            style={{
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                padding: 4,
                                color: 'var(--stone)',
                                display: 'flex',
                                alignItems: 'center',
                            }}
                            aria-label="Close guide"
                        >
                            <X size={16} />
                        </button>
                    </div>

                    {/* Title */}
                    <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)', margin: '0 0 6px' }}>
                        {step.title}
                    </h3>

                    {/* Body */}
                    <p style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--stone)', margin: '0 0 18px' }}>
                        {step.body}
                    </p>

                    {/* Step dots */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 16 }}>
                        {OFFICE_GUIDE_STEPS.map((_, i) => (
                            <div
                                key={i}
                                style={{
                                    height: 4,
                                    borderRadius: 2,
                                    transition: 'all 0.3s ease',
                                    ...(i === currentStep
                                        ? { width: 20, backgroundColor: 'var(--accent)' }
                                        : i < currentStep
                                            ? { width: 8, backgroundColor: 'var(--accent)', opacity: 0.35 }
                                            : { width: 8, backgroundColor: 'var(--whisper)' }),
                                }}
                            />
                        ))}
                    </div>

                    {/* Actions */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <button
                            onClick={dismiss}
                            style={{
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                fontSize: 13,
                                color: 'var(--stone)',
                                padding: 0,
                            }}
                        >
                            I'll explore myself
                        </button>
                        <button
                            onClick={advance}
                            style={{
                                padding: '7px 16px',
                                fontSize: 13,
                                fontWeight: 500,
                                backgroundColor: 'var(--accent)',
                                color: '#fff',
                                border: 'none',
                                borderRadius: 'var(--radius-md, 8px)',
                                cursor: 'pointer',
                                transition: 'background-color 0.15s',
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--accent-hover)')}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--accent)')}
                        >
                            {isLast ? 'All set!' : 'Got it'}
                        </button>
                    </div>
                </motion.div>
            </AnimatePresence>
        </>
    );
}
