'use client';

import React, { useState, useEffect, useRef } from 'react';
import { X, ChevronRight, ChevronLeft, Sparkles } from 'lucide-react';

export interface TourStep {
    targetId: string;
    title: string;
    description: string;
    position?: 'top' | 'bottom' | 'left' | 'right';
}

interface SpotlightTourProps {
    steps: TourStep[];
    storageKey: string;
    onComplete?: () => void;
}

export function SpotlightTour({ steps, storageKey, onComplete }: SpotlightTourProps) {
    const [currentStep, setCurrentStep] = useState(0);
    const [isVisible, setIsVisible] = useState(false);
    const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
    const tooltipRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        // Check if tour was already completed
        const completed = localStorage.getItem(storageKey);
        if (!completed) {
            // Small delay to let page render
            const timer = setTimeout(() => setIsVisible(true), 500);
            return () => clearTimeout(timer);
        }
        return undefined;
    }, [storageKey]);

    useEffect(() => {
        if (!isVisible || !steps[currentStep]) return;

        const updatePosition = () => {
            const target = document.getElementById(steps[currentStep].targetId);
            if (target) {
                const rect = target.getBoundingClientRect();
                setTargetRect(rect);
                target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        };

        updatePosition();
        window.addEventListener('resize', updatePosition);
        return () => window.removeEventListener('resize', updatePosition);
    }, [currentStep, isVisible, steps]);

    const handleNext = () => {
        if (currentStep < steps.length - 1) {
            setCurrentStep(currentStep + 1);
        } else {
            handleComplete();
        }
    };

    const handlePrev = () => {
        if (currentStep > 0) {
            setCurrentStep(currentStep - 1);
        }
    };

    const handleComplete = () => {
        localStorage.setItem(storageKey, 'true');
        setIsVisible(false);
        onComplete?.();
    };

    const handleSkip = () => {
        handleComplete();
    };

    if (!isVisible || !targetRect) return null;

    const step = steps[currentStep];
    const position = step.position || 'bottom';

    // Calculate tooltip position
    let tooltipStyle: React.CSSProperties = {
        position: 'fixed',
        zIndex: 10001,
        maxWidth: 320,
    };

    const padding = 16;
    switch (position) {
        case 'bottom':
            tooltipStyle.top = targetRect.bottom + padding;
            tooltipStyle.left = targetRect.left + (targetRect.width / 2) - 160;
            break;
        case 'top':
            tooltipStyle.bottom = window.innerHeight - targetRect.top + padding;
            tooltipStyle.left = targetRect.left + (targetRect.width / 2) - 160;
            break;
        case 'left':
            tooltipStyle.top = targetRect.top + (targetRect.height / 2) - 60;
            tooltipStyle.right = window.innerWidth - targetRect.left + padding;
            break;
        case 'right':
            tooltipStyle.top = targetRect.top + (targetRect.height / 2) - 60;
            tooltipStyle.left = targetRect.right + padding;
            break;
    }

    return (
        <>
            {/* Overlay with spotlight cutout */}
            <div
                style={{
                    position: 'fixed',
                    inset: 0,
                    zIndex: 9999,
                    pointerEvents: 'none',
                }}
            >
                <svg width="100%" height="100%" style={{ position: 'absolute' }}>
                    <defs>
                        <mask id="spotlight-mask">
                            <rect x="0" y="0" width="100%" height="100%" fill="white" />
                            <rect
                                x={targetRect.left - 8}
                                y={targetRect.top - 8}
                                width={targetRect.width + 16}
                                height={targetRect.height + 16}
                                rx="12"
                                fill="black"
                            />
                        </mask>
                    </defs>
                    <rect
                        x="0"
                        y="0"
                        width="100%"
                        height="100%"
                        fill="rgba(0, 0, 0, 0.6)"
                        mask="url(#spotlight-mask)"
                    />
                </svg>

                {/* Highlight border */}
                <div
                    style={{
                        position: 'fixed',
                        left: targetRect.left - 8,
                        top: targetRect.top - 8,
                        width: targetRect.width + 16,
                        height: targetRect.height + 16,
                        border: '2px solid #6172f3',
                        borderRadius: 12,
                        boxShadow: '0 0 0 4px rgba(97, 114, 243, 0.2)',
                        pointerEvents: 'none',
                    }}
                />
            </div>

            {/* Click blocker */}
            <div
                style={{
                    position: 'fixed',
                    inset: 0,
                    zIndex: 10000,
                }}
                onClick={(e) => e.stopPropagation()}
            />

            {/* Tooltip */}
            <div
                ref={tooltipRef}
                style={{
                    ...tooltipStyle,
                    backgroundColor: '#fff',
                    borderRadius: 12,
                    boxShadow: '0 20px 40px rgba(0, 0, 0, 0.15)',
                    padding: 20,
                    fontFamily: 'Inter, sans-serif',
                }}
            >
                {/* Header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Sparkles size={18} style={{ color: '#6172f3' }} />
                        <span style={{ fontSize: 13, color: '#939395' }}>
                            Step {currentStep + 1} of {steps.length}
                        </span>
                    </div>
                    <button
                        onClick={handleSkip}
                        style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            padding: 4,
                            color: '#939395',
                        }}
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Content */}
                <h3 style={{ fontSize: 16, fontWeight: 600, color: '#0f1013', margin: '0 0 8px' }}>
                    {step.title}
                </h3>
                <p style={{ fontSize: 14, color: '#636466', margin: '0 0 20px', lineHeight: 1.5 }}>
                    {step.description}
                </p>

                {/* Actions */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <button
                        onClick={handleSkip}
                        style={{
                            fontSize: 13,
                            color: '#939395',
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                        }}
                    >
                        Skip tour
                    </button>

                    <div style={{ display: 'flex', gap: 8 }}>
                        {currentStep > 0 && (
                            <button
                                onClick={handlePrev}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    padding: '8px 14px',
                                    fontSize: 13,
                                    backgroundColor: '#f8f8f8',
                                    border: '1px solid #e7e7e9',
                                    borderRadius: 8,
                                    cursor: 'pointer',
                                    color: '#636466',
                                }}
                            >
                                <ChevronLeft size={14} />
                                Back
                            </button>
                        )}
                        <button
                            onClick={handleNext}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '8px 14px',
                                fontSize: 13,
                                backgroundColor: 'var(--accent)',
                                border: 'none',
                                borderRadius: 8,
                                cursor: 'pointer',
                                color: '#fff',
                                fontWeight: 500,
                            }}
                        >
                            {currentStep === steps.length - 1 ? 'Done' : 'Next'}
                            {currentStep < steps.length - 1 && <ChevronRight size={14} />}
                        </button>
                    </div>
                </div>
            </div>
        </>
    );
}

// Pre-defined tour steps for Command Center
export const COMMAND_CENTER_TOUR_STEPS: TourStep[] = [
    {
        targetId: 'cc-health-score',
        title: 'Health Score',
        description: 'Your project\'s overall health at a glance. Green (80%+) means excellent, yellow (50-79%) needs attention, red (<50%) requires immediate action.',
        position: 'bottom',
    },
    {
        targetId: 'cc-tasks',
        title: 'Task Progress',
        description: 'Track how many tasks have been completed vs total. The progress bar shows your completion rate visually.',
        position: 'bottom',
    },
    {
        targetId: 'cc-deliverables',
        title: 'Deliverables',
        description: 'All outputs created by AI agents - wireframes, documents, designs. Quality score shows the average rating.',
        position: 'bottom',
    },
    {
        targetId: 'cc-gap-radar',
        title: 'Gap Radar',
        description: 'AI continuously analyzes your project for missing elements or potential issues. Green means everything looks good!',
        position: 'left',
    },
    {
        targetId: 'cc-upcoming-actions',
        title: 'Upcoming actions',
        description: 'AI-suggested next steps for your project. These are tasks the system recommends based on current progress.',
        position: 'right',
    },
    {
        targetId: 'cc-run-analysis',
        title: 'Run Analysis',
        description: 'Click here to trigger an immediate AI analysis cycle. The system will review your project and suggest improvements.',
        position: 'bottom',
    },
];
