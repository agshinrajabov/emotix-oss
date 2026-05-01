'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Info } from 'lucide-react';

interface InfoTooltipProps {
    content: string;
    position?: 'top' | 'bottom' | 'left' | 'right';
    iconSize?: number;
}

export function InfoTooltip({ content, position = 'top', iconSize = 14 }: InfoTooltipProps) {
    const [isVisible, setIsVisible] = useState(false);
    const [tooltipPosition, setTooltipPosition] = useState({ top: 0, left: 0 });
    const iconRef = useRef<HTMLButtonElement>(null);
    const tooltipRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isVisible || !iconRef.current || !tooltipRef.current) return;

        const iconRect = iconRef.current.getBoundingClientRect();
        const tooltipRect = tooltipRef.current.getBoundingClientRect();
        const padding = 8;

        let top = 0;
        let left = 0;

        switch (position) {
            case 'top':
                top = iconRect.top - tooltipRect.height - padding;
                left = iconRect.left + (iconRect.width / 2) - (tooltipRect.width / 2);
                break;
            case 'bottom':
                top = iconRect.bottom + padding;
                left = iconRect.left + (iconRect.width / 2) - (tooltipRect.width / 2);
                break;
            case 'left':
                top = iconRect.top + (iconRect.height / 2) - (tooltipRect.height / 2);
                left = iconRect.left - tooltipRect.width - padding;
                break;
            case 'right':
                top = iconRect.top + (iconRect.height / 2) - (tooltipRect.height / 2);
                left = iconRect.right + padding;
                break;
        }

        // Keep tooltip within viewport
        left = Math.max(8, Math.min(left, window.innerWidth - tooltipRect.width - 8));
        top = Math.max(8, Math.min(top, window.innerHeight - tooltipRect.height - 8));

        setTooltipPosition({ top, left });
    }, [isVisible, position]);

    return (
        <>
            <button
                ref={iconRef}
                onMouseEnter={() => setIsVisible(true)}
                onMouseLeave={() => setIsVisible(false)}
                onClick={(e) => {
                    e.stopPropagation();
                    setIsVisible(!isVisible);
                }}
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'none',
                    border: 'none',
                    padding: 2,
                    cursor: 'help',
                    color: '#939395',
                    transition: 'color 0.15s ease',
                }}
                onFocus={() => setIsVisible(true)}
                onBlur={() => setIsVisible(false)}
            >
                <Info size={iconSize} />
            </button>

            {isVisible && (
                <div
                    ref={tooltipRef}
                    style={{
                        position: 'fixed',
                        top: tooltipPosition.top,
                        left: tooltipPosition.left,
                        zIndex: 9999,
                        backgroundColor: '#1a1a1a',
                        color: '#fff',
                        padding: '10px 14px',
                        borderRadius: 8,
                        fontSize: 13,
                        lineHeight: 1.5,
                        maxWidth: 280,
                        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.15)',
                        pointerEvents: 'none',
                        animation: 'fadeIn 0.15s ease',
                    }}
                >
                    {content}
                </div>
            )}

            <style jsx global>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
        </>
    );
}

// Pre-defined tooltip content for Command Center
export const TOOLTIP_CONTENT = {
    healthScore: 'Overall project health based on task completion, deliverable quality, and gap analysis. 80%+ is excellent, 50-79% needs attention.',
    tasks: 'Total tasks created for this project and how many are completed. Used to track overall progress.',
    deliverables: 'AI-generated outputs like wireframes, documents, and designs. Quality score reflects content accuracy and completeness.',
    active: 'Tasks currently being worked on by AI agents. Pending tasks are queued for execution.',
    agents: 'Number of AI team members assigned to this project. Each agent specializes in different tasks.',
    gapRadar: 'AI continuously scans for missing project elements, incomplete tasks, or potential issues.',
    upcomingActions: 'AI-recommended next steps based on project analysis. Click to view or execute.',
    recentDeliverables: 'Latest outputs from AI agents. Quality percentage indicates overall rating.',
    runAnalysis: 'Triggers an immediate AI analysis cycle to evaluate project status and suggest improvements.',
};
