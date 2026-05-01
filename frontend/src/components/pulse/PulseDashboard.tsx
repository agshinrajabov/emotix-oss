'use client';

import React, { useState, useEffect } from 'react';
import {
    TrendingUp,
    TrendingDown,
    Minus,
    CheckCircle2,
    AlertTriangle,
    Lightbulb,
    Info,
    ThumbsUp,
    ThumbsDown,
    Clock,
    Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import {
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
} from 'recharts';
import {
    getLatestPulse,
    getPulseHistory,
    generatePulse,
    approveSuggestedTask,
    dismissSuggestedTask,
    PulseData,
} from '@/lib/api/pulse';
import { InlineSpinner } from '@/components/loading';

// Types
interface PulseInsight {
    id: string;
    type: 'positive' | 'warning' | 'opportunity' | 'neutral';
    title: string;
    description: string;
    source: 'internal' | 'competitor' | 'market' | 'analytics';
    priority: number;
    createdAt: string;
}

interface PulseSuggestedTask {
    id: string;
    title: string;
    description: string;
    assignToRole: string;
    tool: string;
    priority: 'high' | 'medium' | 'low';
    estimatedCredits: number;
    status: 'pending' | 'approved' | 'dismissed' | 'executed';
    approvedAt?: string;
    executedAt?: string;
}

interface PulseDashboardProps {
    projectId: string;
}

// Health Score Gauge Component
const HealthScoreGauge: React.FC<{ score: number; trend: string }> = ({ score, trend }) => {
    const getScoreColor = (score: number) => {
        if (score >= 70) return 'var(--success)';
        if (score >= 40) return 'var(--warning)';
        return 'var(--error)';
    };

    const getTrendIcon = () => {
        switch (trend) {
            case 'improving':
                return <TrendingUp style={{ width: 20, height: 20, color: 'var(--success)' }} />;
            case 'declining':
                return <TrendingDown style={{ width: 20, height: 20, color: 'var(--error)' }} />;
            default:
                return <Minus style={{ width: 20, height: 20, color: 'var(--stone)' }} />;
        }
    };

    const color = getScoreColor(score);
    const percentage = (score / 100) * 283; // 283 is the circumference of the circle

    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: 24,
            background: 'var(--paper)',
            borderRadius: 16,
            border: '1px solid var(--whisper)',
        }}>
            {/* SVG Gauge */}
            <div style={{ position: 'relative', width: 120, height: 120, marginBottom: 16 }}>
                <svg width="120" height="120" viewBox="0 0 120 120">
                    {/* Background circle */}
                    <circle
                        cx="60"
                        cy="60"
                        r="45"
                        fill="none"
                        stroke="var(--whisper)"
                        strokeWidth="10"
                    />
                    {/* Progress circle */}
                    <circle
                        cx="60"
                        cy="60"
                        r="45"
                        fill="none"
                        stroke={color}
                        strokeWidth="10"
                        strokeDasharray={`${percentage} 283`}
                        strokeDashoffset="0"
                        transform="rotate(-90 60 60)"
                        strokeLinecap="round"
                        style={{ transition: 'stroke-dasharray 0.5s ease' }}
                    />
                </svg>
                {/* Score in center */}
                <div style={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    textAlign: 'center',
                }}>
                    <div style={{ fontSize: 32, fontWeight: 700, color }}>{score}</div>
                    <div style={{ fontSize: 12, color: 'var(--stone)' }}>/100</div>
                </div>
            </div>

            {/* Trend */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 14,
                color: 'var(--ink)',
            }}>
                {getTrendIcon()}
                <span style={{ textTransform: 'capitalize' }}>{trend}</span>
            </div>

            <div style={{
                marginTop: 8,
                fontSize: 12,
                color: 'var(--stone)',
            }}>
                Health Score
            </div>
        </div>
    );
};

// Health Score Trend Chart
const HealthTrendChart: React.FC<{ history: PulseData[] }> = ({ history }) => {
    if (history.length < 2) return null;

    const chartData = [...history]
        .reverse()
        .map(p => ({
            week: `W${p.weekNumber}`,
            score: p.healthScore,
        }));

    return (
        <div style={{
            marginTop: 16,
            padding: 16,
            background: 'var(--paper)',
            borderRadius: 12,
            border: '1px solid var(--whisper)',
        }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', marginBottom: 12 }}>
                HEALTH TREND
            </div>
            <ResponsiveContainer width="100%" height={140}>
                <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--whisper)" />
                    <XAxis
                        dataKey="week"
                        tick={{ fontSize: 11, fill: 'var(--stone)' }}
                        axisLine={{ stroke: 'var(--whisper)' }}
                        tickLine={false}
                    />
                    <YAxis
                        domain={[0, 100]}
                        tick={{ fontSize: 11, fill: 'var(--stone)' }}
                        axisLine={{ stroke: 'var(--whisper)' }}
                        tickLine={false}
                        width={30}
                    />
                    <Tooltip
                        contentStyle={{
                            background: 'var(--paper)',
                            border: '1px solid var(--whisper)',
                            borderRadius: 8,
                            fontSize: 12,
                        }}
                    />
                    <Line
                        type="monotone"
                        dataKey="score"
                        stroke="var(--accent)"
                        strokeWidth={2}
                        dot={{ r: 4, fill: 'var(--accent)', stroke: 'var(--paper)', strokeWidth: 2 }}
                        activeDot={{ r: 6, fill: 'var(--accent)' }}
                    />
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
};

// Insight Card Component
const InsightCard: React.FC<{ insight: PulseInsight }> = ({ insight }) => {
    const getInsightStyle = () => {
        switch (insight.type) {
            case 'positive':
                return {
                    bg: 'color-mix(in srgb, var(--success) 8%, var(--paper))',
                    border: 'color-mix(in srgb, var(--success) 30%, transparent)',
                    icon: <CheckCircle2 style={{ width: 16, height: 16, color: 'var(--success)' }} />,
                };
            case 'warning':
                return {
                    bg: 'color-mix(in srgb, var(--warning) 8%, var(--paper))',
                    border: 'color-mix(in srgb, var(--warning) 30%, transparent)',
                    icon: <AlertTriangle style={{ width: 16, height: 16, color: 'var(--warning)' }} />,
                };
            case 'opportunity':
                return {
                    bg: 'color-mix(in srgb, var(--info) 8%, var(--paper))',
                    border: 'color-mix(in srgb, var(--info) 30%, transparent)',
                    icon: <Lightbulb style={{ width: 16, height: 16, color: 'var(--info)' }} />,
                };
            default:
                return {
                    bg: 'var(--paper)',
                    border: 'var(--whisper)',
                    icon: <Info style={{ width: 16, height: 16, color: 'var(--stone)' }} />,
                };
        }
    };

    const style = getInsightStyle();

    return (
        <div style={{
            background: style.bg,
            border: `1px solid ${style.border}`,
            borderRadius: 12,
            padding: 16,
            marginBottom: 12,
        }}>
            <div style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 12,
            }}>
                <div style={{ marginTop: 2 }}>{style.icon}</div>
                <div style={{ flex: 1 }}>
                    <div style={{
                        fontSize: 14,
                        fontWeight: 600,
                        color: 'var(--ink)',
                        marginBottom: 4,
                    }}>
                        {insight.title}
                    </div>
                    <div style={{
                        fontSize: 13,
                        lineHeight: 1.5,
                        color: 'var(--stone)',
                    }}>
                        {insight.description}
                    </div>
                    <div style={{
                        marginTop: 8,
                        fontSize: 11,
                        color: 'var(--stone)',
                        textTransform: 'capitalize',
                    }}>
                        Source: {insight.source}
                    </div>
                </div>
            </div>
        </div>
    );
};

// Suggested Task Card Component
const SuggestedTaskCard: React.FC<{
    task: PulseSuggestedTask;
    onApprove: () => void;
    onDismiss: () => void;
    isApproving: boolean;
}> = ({ task, onApprove, onDismiss, isApproving }) => {
    const getPriorityStyle = () => {
        switch (task.priority) {
            case 'high':
                return { bg: 'var(--error)', text: 'var(--paper)' };
            case 'medium':
                return { bg: 'var(--warning)', text: 'var(--paper)' };
            default:
                return { bg: 'var(--whisper)', text: 'var(--ink)' };
        }
    };

    const priorityStyle = getPriorityStyle();
    const isPending = task.status === 'pending';

    return (
        <div style={{
            background: 'var(--paper)',
            border: '1px solid var(--whisper)',
            borderRadius: 12,
            padding: 16,
            marginBottom: 12,
            opacity: isPending ? 1 : 0.6,
        }}>
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                marginBottom: 8,
            }}>
                <div style={{
                    fontSize: 14,
                    fontWeight: 600,
                    color: 'var(--ink)',
                    flex: 1,
                }}>
                    {task.title}
                </div>
                <span style={{
                    padding: '2px 8px',
                    borderRadius: 4,
                    fontSize: 11,
                    fontWeight: 500,
                    background: priorityStyle.bg,
                    color: priorityStyle.text,
                    textTransform: 'uppercase',
                }}>
                    {task.priority}
                </span>
            </div>

            <div style={{
                fontSize: 13,
                lineHeight: 1.5,
                color: 'var(--stone)',
                marginBottom: 12,
            }}>
                {task.description}
            </div>

            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
            }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 12,
                    color: 'var(--stone)',
                }}>
                    <Zap style={{ width: 14, height: 14 }} />
                    <span>Est. {task.estimatedCredits} credits</span>
                </div>

                {isPending ? (
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button
                            onClick={onDismiss}
                            disabled={isApproving}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '6px 12px',
                                border: '1px solid var(--whisper)',
                                borderRadius: 6,
                                background: 'var(--paper)',
                                color: 'var(--stone)',
                                fontSize: 12,
                                cursor: 'pointer',
                            }}
                        >
                            <ThumbsDown style={{ width: 14, height: 14 }} />
                            Dismiss
                        </button>
                        <button
                            onClick={onApprove}
                            disabled={isApproving}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '6px 12px',
                                border: 'none',
                                borderRadius: 6,
                                background: 'var(--accent)',
                                color: 'var(--paper)',
                                fontSize: 12,
                                cursor: 'pointer',
                            }}
                        >
                            {isApproving ? (
                                <InlineSpinner size="sm" />
                            ) : (
                                <ThumbsUp style={{ width: 14, height: 14 }} />
                            )}
                            Approve
                        </button>
                    </div>
                ) : (
                    <span style={{
                        fontSize: 12,
                        color: task.status === 'approved' ? 'var(--success)' : 'var(--stone)',
                        textTransform: 'capitalize',
                    }}>
                        {task.status}
                    </span>
                )}
            </div>
        </div>
    );
};

// Main Pulse Dashboard Component
export const PulseDashboard: React.FC<PulseDashboardProps> = ({ projectId }) => {
    const [pulse, setPulse] = useState<PulseData | null>(null);
    const [history, setHistory] = useState<PulseData[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [approvingTaskId, setApprovingTaskId] = useState<string | null>(null);
    const [generatingPulse, setGeneratingPulse] = useState(false);

    // Fetch latest pulse and history
    const fetchData = async () => {
        try {
            setLoading(true);
            const [latestPulse, historyResult] = await Promise.all([
                getLatestPulse(projectId),
                getPulseHistory(projectId, 12).catch(() => ({ pulses: [], total: 0, hasMore: false })),
            ]);
            setPulse(latestPulse);
            setHistory(historyResult.pulses);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load pulse');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (projectId) {
            fetchData();
        }
    }, [projectId]);

    // Generate pulse manually
    const handleGeneratePulse = async () => {
        try {
            setGeneratingPulse(true);
            const newPulse = await generatePulse(projectId);
            setPulse(newPulse);
            toast.success('Pulse generated successfully!');
            // Refresh history
            const historyResult = await getPulseHistory(projectId, 12);
            setHistory(historyResult.pulses);
        } catch (err) {
            toast.error('Failed to generate pulse');
        } finally {
            setGeneratingPulse(false);
        }
    };

    // Approve suggested task
    const handleApproveTask = async (taskId: string) => {
        if (!pulse) return;
        try {
            setApprovingTaskId(taskId);
            await approveSuggestedTask(pulse.id, taskId);

            // Update local state
            setPulse(prev => {
                if (!prev) return prev;
                return {
                    ...prev,
                    suggestedTasks: prev.suggestedTasks.map(t =>
                        t.id === taskId ? { ...t, status: 'approved' as const, approvedAt: new Date().toISOString() } : t
                    ),
                    tasksApproved: prev.tasksApproved + 1,
                };
            });

            toast.success('Task approved! Credits will be charged on execution.');
        } catch (err) {
            toast.error('Failed to approve task');
        } finally {
            setApprovingTaskId(null);
        }
    };

    // Dismiss suggested task
    const handleDismissTask = async (taskId: string) => {
        if (!pulse) return;
        try {
            await dismissSuggestedTask(pulse.id, taskId);

            // Update local state
            setPulse(prev => {
                if (!prev) return prev;
                return {
                    ...prev,
                    suggestedTasks: prev.suggestedTasks.map(t =>
                        t.id === taskId ? { ...t, status: 'dismissed' as const } : t
                    ),
                };
            });

            toast.success('Task dismissed');
        } catch (err) {
            toast.error('Failed to dismiss task');
        }
    };

    if (loading) {
        return (
            <div style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                height: 400,
                color: 'var(--stone)',
            }}>
                <InlineSpinner size="md" />
            </div>
        );
    }

    if (error) {
        return (
            <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: 400,
                color: 'var(--error)',
            }}>
                <AlertTriangle style={{ width: 48, height: 48, marginBottom: 16 }} />
                <p>{error}</p>
            </div>
        );
    }

    if (!pulse) {
        return (
            <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: 400,
                textAlign: 'center',
                padding: 32,
            }}>
                <div style={{
                    width: 80,
                    height: 80,
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, var(--accent), var(--accent-hover))',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 24,
                }}>
                    <Zap style={{ width: 40, height: 40, color: 'var(--paper)' }} />
                </div>
                <h3 style={{ fontSize: 20, fontWeight: 600, color: 'var(--ink)', marginBottom: 8 }}>
                    No Pulse Yet
                </h3>
                <p style={{ fontSize: 14, color: 'var(--stone)', marginBottom: 24, maxWidth: 400 }}>
                    Weekly pulses are generated automatically. You can also generate one manually to get immediate insights.
                </p>
                <button
                    onClick={handleGeneratePulse}
                    disabled={generatingPulse}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '12px 24px',
                        border: 'none',
                        borderRadius: 8,
                        background: 'var(--accent)',
                        color: 'var(--paper)',
                        fontSize: 14,
                        fontWeight: 500,
                        cursor: 'pointer',
                    }}
                >
                    {generatingPulse ? (
                        <>
                            <InlineSpinner size="md" />
                            Generating...
                        </>
                    ) : (
                        <>
                            <Zap style={{ width: 18, height: 18 }} />
                            Generate Pulse Now
                        </>
                    )}
                </button>
            </div>
        );
    }

    return (
        <div style={{ padding: 24 }}>
            {/* Header */}
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 24,
            }}>
                <div>
                    <h2 style={{ fontSize: 20, fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
                        Weekly Pulse
                    </h2>
                    <p style={{ fontSize: 14, color: 'var(--stone)', marginTop: 4 }}>
                        Week {pulse.weekNumber}, {pulse.year}
                    </p>
                </div>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 12,
                    color: 'var(--stone)',
                }}>
                    <Clock style={{ width: 14, height: 14 }} />
                    {new Date(pulse.createdAt).toLocaleDateString()}
                </div>
            </div>

            {/* Main Grid */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: '300px 1fr',
                gap: 24,
            }}>
                {/* Left Column - Health Score + Trend Chart */}
                <div>
                    <HealthScoreGauge score={pulse.healthScore} trend={pulse.healthTrend} />

                    {/* Trend Chart */}
                    <HealthTrendChart history={history} />

                    {/* Metrics if available */}
                    {pulse.metrics?.traffic && (
                        <div style={{
                            marginTop: 16,
                            padding: 16,
                            background: 'var(--paper)',
                            borderRadius: 12,
                            border: '1px solid var(--whisper)',
                        }}>
                            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', marginBottom: 12 }}>
                                TRAFFIC STATS
                            </div>
                            <div style={{ display: 'grid', gap: 8 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                                    <span style={{ color: 'var(--stone)' }}>Users</span>
                                    <span style={{ color: 'var(--ink)', fontWeight: 500 }}>{pulse.metrics.traffic.totalUsers.toLocaleString()}</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                                    <span style={{ color: 'var(--stone)' }}>Sessions</span>
                                    <span style={{ color: 'var(--ink)', fontWeight: 500 }}>{pulse.metrics.traffic.totalSessions.toLocaleString()}</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                                    <span style={{ color: 'var(--stone)' }}>Bounce Rate</span>
                                    <span style={{ color: 'var(--ink)', fontWeight: 500 }}>{pulse.metrics.traffic.bounceRate}%</span>
                                </div>
                                {pulse.metrics.traffic.changeFromLastWeek !== undefined && (
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                                        <span style={{ color: 'var(--stone)' }}>vs Last Week</span>
                                        <span style={{
                                            color: pulse.metrics.traffic.changeFromLastWeek >= 0 ? 'var(--success)' : 'var(--error)',
                                            fontWeight: 500,
                                        }}>
                                            {pulse.metrics.traffic.changeFromLastWeek >= 0 ? '+' : ''}{pulse.metrics.traffic.changeFromLastWeek}%
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Right Column - Insights & Tasks */}
                <div>
                    {/* Insights */}
                    {pulse.insights.length > 0 && (
                        <div style={{ marginBottom: 32 }}>
                            <h3 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)', marginBottom: 16 }}>
                                Key Insights
                            </h3>
                            {pulse.insights.map(insight => (
                                <InsightCard key={insight.id} insight={insight} />
                            ))}
                        </div>
                    )}

                    {/* Suggested Tasks */}
                    {pulse.suggestedTasks.length > 0 && (
                        <div>
                            <h3 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)', marginBottom: 16 }}>
                                Suggested Actions
                            </h3>
                            <p style={{ fontSize: 13, color: 'var(--stone)', marginBottom: 16 }}>
                                Approve tasks to queue them for execution. Credits will be charged when tasks run.
                            </p>
                            {pulse.suggestedTasks.map(task => (
                                <SuggestedTaskCard
                                    key={task.id}
                                    task={task}
                                    onApprove={() => handleApproveTask(task.id)}
                                    onDismiss={() => handleDismissTask(task.id)}
                                    isApproving={approvingTaskId === task.id}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default PulseDashboard;
