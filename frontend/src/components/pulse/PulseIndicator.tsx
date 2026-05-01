'use client';

import React, { useState, useEffect } from 'react';
import { Activity, TrendingUp, TrendingDown, Minus, X, Lightbulb, CheckCircle, AlertTriangle, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { getLatestPulse, approveSuggestedTask, dismissSuggestedTask, PulseData } from '@/lib/api/pulse';

interface PulseIndicatorProps {
    projectId: string;
}

/**
 * Minimal Pulse Indicator - A small, non-intrusive health badge
 * Shows health score, expands to show insights on click
 */
export const PulseIndicator: React.FC<PulseIndicatorProps> = ({ projectId }) => {
    const [pulse, setPulse] = useState<PulseData | null>(null);
    const [loading, setLoading] = useState(true);
    const [expanded, setExpanded] = useState(false);

    useEffect(() => {
        const fetchPulse = async () => {
            if (!projectId) return;

            try {
                const data = await getLatestPulse(projectId);
                setPulse(data);
            } catch (err) {
                console.error('Failed to fetch pulse:', err);
            } finally {
                setLoading(false);
            }
        };

        fetchPulse();
    }, [projectId]);

    // Don't show anything if no pulse data
    if (loading || !pulse) return null;

    const getScoreColor = (score: number) => {
        if (score >= 70) return 'var(--success)';
        if (score >= 40) return 'var(--warning)';
        return 'var(--error)';
    };

    const getTrendIcon = () => {
        switch (pulse.healthTrend) {
            case 'improving':
                return <TrendingUp style={{ width: 12, height: 12, color: 'var(--success)' }} />;
            case 'declining':
                return <TrendingDown style={{ width: 12, height: 12, color: 'var(--error)' }} />;
            default:
                return <Minus style={{ width: 12, height: 12, color: 'var(--stone)' }} />;
        }
    };

    const getInsightIcon = (type: string) => {
        switch (type) {
            case 'positive':
                return <CheckCircle style={{ width: 14, height: 14, color: 'var(--success)' }} />;
            case 'warning':
                return <AlertTriangle style={{ width: 14, height: 14, color: 'var(--warning)' }} />;
            case 'opportunity':
                return <Lightbulb style={{ width: 14, height: 14, color: 'var(--info)' }} />;
            default:
                return <Activity style={{ width: 14, height: 14, color: 'var(--stone)' }} />;
        }
    };

    const scoreColor = getScoreColor(pulse.healthScore);
    const pendingTasks = pulse.suggestedTasks.filter(t => t.status === 'pending');

    const handleAction = async (taskId: string, action: 'approve' | 'dismiss') => {
        if (!pulse) return;

        // Optimistic update
        const taskToUpdate = pulse.suggestedTasks.find(t => t.id === taskId);
        if (!taskToUpdate) return;

        const getBoostRange = (priority: string) => {
            switch (priority) {
                case 'high': return { min: 4, max: 6 };
                case 'medium': return { min: 2, max: 4 };
                default: return { min: 1, max: 2 };
            }
        };

        // Remove from list immediately
        setPulse(prev => prev ? ({
            ...prev,
            suggestedTasks: prev.suggestedTasks.map(t =>
                t.id === taskId ? { ...t, status: action === 'approve' ? 'approved' as const : 'dismissed' as const } : t
            )
        }) : null);

        // Show feedback with potential boost
        if (action === 'approve') {
            const boost = getBoostRange(taskToUpdate.priority);
            toast.success('Task approved!', {
                description: `${taskToUpdate.estimatedCredits} credits • Potential: +${boost.min}-${boost.max} health points (next week's pulse)`,
                duration: 5000,
            });
        } else {
            toast.info('Task dismissed');
        }

        try {
            if (action === 'approve') {
                await approveSuggestedTask(pulse.id, taskId);
            } else {
                await dismissSuggestedTask(pulse.id, taskId);
            }
        } catch (err) {
            console.error(`Failed to ${action} task:`, err);
            toast.error(`Failed to ${action} task`);
            // Revert on error
            setPulse(prev => prev ? ({
                ...prev,
                suggestedTasks: prev.suggestedTasks.map(t =>
                    t.id === taskId ? { ...t, status: 'pending' as const } : t
                )
            }) : null);
        }
    };

    return (
        <>
            {/* Minimal Badge - Always visible */}
            <button
                onClick={() => setExpanded(!expanded)}
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    background: `color-mix(in srgb, ${scoreColor} 8%, transparent)`,
                    border: `1px solid color-mix(in srgb, ${scoreColor} 25%, transparent)`,
                    borderRadius: 20,
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                }}
                title={`Weekly Pulse - Health Score: ${pulse.healthScore}`}
            >
                <Activity style={{ width: 14, height: 14, color: scoreColor }} />
                <span style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: scoreColor,
                }}>
                    {pulse.healthScore}
                </span>
                {getTrendIcon()}

                {/* Notification dot for pending tasks */}
                {pendingTasks.length > 0 && (
                    <span style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: 'var(--error)',
                        marginLeft: -2,
                    }} />
                )}
            </button>

            {/* Expanded Panel - Slide over */}
            {expanded && (
                <>
                    {/* Backdrop */}
                    <div
                        onClick={() => setExpanded(false)}
                        style={{
                            position: 'fixed',
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            background: 'rgba(0, 0, 0, 0.3)',
                            zIndex: 40,
                        }}
                    />

                    {/* Panel */}
                    <div
                        style={{
                            position: 'fixed',
                            top: 0,
                            right: 0,
                            bottom: 0,
                            width: 380,
                            background: 'var(--paper)',
                            boxShadow: '-4px 0 20px rgba(0, 0, 0, 0.1)',
                            zIndex: 50,
                            display: 'flex',
                            flexDirection: 'column',
                            animation: 'slideIn 0.2s ease-out',
                        }}
                    >
                        {/* Header */}
                        <div style={{
                            padding: '16px 20px',
                            borderBottom: '1px solid var(--whisper)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                        }}>
                            <div>
                                <h3 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
                                    Weekly Pulse
                                </h3>
                                <p style={{ fontSize: 12, color: 'var(--stone)', marginTop: 4 }}>
                                    Week {pulse.weekNumber}, {pulse.year}
                                </p>
                            </div>
                            <button
                                onClick={() => setExpanded(false)}
                                style={{
                                    padding: 8,
                                    border: 'none',
                                    background: 'transparent',
                                    cursor: 'pointer',
                                    borderRadius: 8,
                                }}
                            >
                                <X style={{ width: 18, height: 18, color: 'var(--stone)' }} />
                            </button>
                        </div>

                        {/* Content */}
                        <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
                            {/* Health Score */}
                            <div style={{
                                textAlign: 'center',
                                padding: 20,
                                background: `color-mix(in srgb, ${scoreColor} 6%, transparent)`,
                                borderRadius: 12,
                                marginBottom: 20,
                            }}>
                                <div style={{ fontSize: 48, fontWeight: 700, color: scoreColor }}>
                                    {pulse.healthScore}
                                </div>
                                <div style={{ fontSize: 13, color: 'var(--stone)', marginTop: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                                    Health Score {getTrendIcon()}
                                    <span style={{ textTransform: 'capitalize' }}>{pulse.healthTrend}</span>
                                </div>
                            </div>

                            {/* Insights */}
                            {pulse.insights.length > 0 && (
                                <div style={{ marginBottom: 20 }}>
                                    <h4 style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                        Key Insights
                                    </h4>
                                    {pulse.insights.slice(0, 3).map(insight => (
                                        <div
                                            key={insight.id}
                                            style={{
                                                display: 'flex',
                                                gap: 10,
                                                padding: 12,
                                                background: 'var(--paper)',
                                                borderRadius: 8,
                                                marginBottom: 8,
                                                border: '1px solid var(--whisper)',
                                            }}
                                        >
                                            {getInsightIcon(insight.type)}
                                            <div style={{ flex: 1 }}>
                                                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>
                                                    {insight.title}
                                                </div>
                                                <div style={{ fontSize: 12, color: 'var(--stone)', marginTop: 2, lineHeight: 1.4 }}>
                                                    {insight.description.length > 100
                                                        ? insight.description.slice(0, 100) + '...'
                                                        : insight.description}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Suggested Tasks */}
                            {pendingTasks.length > 0 ? (
                                <div>
                                    <h4 style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                        Suggested Actions ({pendingTasks.length})
                                    </h4>
                                    {pendingTasks.slice(0, 3).map(task => (
                                        <div
                                            key={task.id}
                                            style={{
                                                padding: 12,
                                                background: 'var(--paper)',
                                                border: '1px solid var(--whisper)',
                                                borderRadius: 8,
                                                marginBottom: 8,
                                                transition: 'all 0.2s ease',
                                            }}
                                        >
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)', flex: 1, paddingRight: 8 }}>
                                                    {task.title}
                                                </div>
                                                <span style={{
                                                    padding: '2px 6px',
                                                    fontSize: 10,
                                                    fontWeight: 600,
                                                    borderRadius: 4,
                                                    background: task.priority === 'high'
                                                        ? 'color-mix(in srgb, var(--error) 10%, transparent)'
                                                        : task.priority === 'medium'
                                                            ? 'color-mix(in srgb, var(--warning) 10%, transparent)'
                                                            : 'var(--paper)',
                                                    color: task.priority === 'high'
                                                        ? 'var(--error)'
                                                        : task.priority === 'medium'
                                                            ? 'var(--warning)'
                                                            : 'var(--stone)',
                                                    textTransform: 'uppercase',
                                                }}>
                                                    {task.priority}
                                                </span>
                                            </div>
                                            <div style={{ fontSize: 11, color: 'var(--stone)', marginTop: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                                    <Zap style={{ width: 12, height: 12 }} />
                                                    {task.estimatedCredits} credits
                                                </div>

                                                {/* Action Buttons */}
                                                <div style={{ display: 'flex', gap: 8 }}>
                                                    <button
                                                        onClick={() => handleAction(task.id, 'dismiss')}
                                                        style={{
                                                            padding: '4px 8px',
                                                            fontSize: 11,
                                                            fontWeight: 500,
                                                            color: 'var(--stone)',
                                                            background: 'var(--whisper)',
                                                            border: 'none',
                                                            borderRadius: 4,
                                                            cursor: 'pointer',
                                                        }}
                                                    >
                                                        Dismiss
                                                    </button>
                                                    <button
                                                        onClick={() => handleAction(task.id, 'approve')}
                                                        style={{
                                                            padding: '4px 8px',
                                                            fontSize: 11,
                                                            fontWeight: 500,
                                                            color: 'var(--paper)',
                                                            background: 'var(--success)',
                                                            border: 'none',
                                                            borderRadius: 4,
                                                            cursor: 'pointer',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: 4,
                                                        }}
                                                    >
                                                        Approve
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div style={{
                                    padding: 24,
                                    textAlign: 'center',
                                    background: 'var(--paper)',
                                    border: '1px solid var(--whisper)',
                                    borderRadius: 12,
                                    color: 'var(--stone)',
                                    fontSize: 13
                                }}>
                                    <CheckCircle style={{ width: 24, height: 24, color: 'var(--success)', margin: '0 auto 8px', opacity: 0.5 }} />
                                    No pending actions. Great job!
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div style={{
                            padding: 16,
                            borderTop: '1px solid var(--whisper)',
                            textAlign: 'center',
                        }}>
                            <p style={{ fontSize: 11, color: 'var(--stone)' }}>
                                Generated {new Date(pulse.createdAt).toLocaleDateString()}
                            </p>
                        </div>
                    </div>
                </>
            )}

            <style jsx global>{`
        @keyframes slideIn {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
      `}</style>
        </>
    );
};


export default PulseIndicator;
