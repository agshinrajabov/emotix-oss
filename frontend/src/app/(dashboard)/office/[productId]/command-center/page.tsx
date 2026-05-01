'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
    ArrowLeft,
    Activity,
    Target,
    AlertTriangle,
    TrendingUp,
    Users,
    CheckCircle2,
    Clock,
    AlertCircle,
    FileText,
    RefreshCw,
    Play,
    Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '@/lib/store/authStore';
import { useCreditErrorStore } from '@/lib/hooks/useCreditError';
import { SpotlightTour, COMMAND_CENTER_TOUR_STEPS, InfoTooltip, TOOLTIP_CONTENT } from '@/components/onboarding';
import { useResponsive } from '@/hooks/useResponsive';
import { LoadingScreen, GenericAnimation, InlineSpinner } from '@/components/loading';

interface CommandCenterData {
    project: {
        id: string;
        name: string;
        description: string;
        isAutonomous: boolean;
        createdAt: string;
        workspaceId: string;
    };
    missionControl: {
        healthScore: number;
        taskCompletionRate: number;
        avgDeliverableQuality: number;
        totalTasks: number;
        completedTasks: number;
        inProgressTasks: number;
        pendingTasks: number;
        failedTasks: number;
        totalDeliverables: number;
        totalAgents: number;
    };
    autonomousStatus: {
        enabled: boolean;
        phase: string;
        lastCycleAt: string | null;
        nextCycleAt: string | null;
        cycleInterval: number;
    };
    budgetStatus: {
        dailyCost: number;
        limit: number;
        remaining: number;
        percentage: number;
    };
    activeOperations: Array<{
        id: string;
        title: string;
        status: string;
        agent: { id: string; name: string; role: string } | null;
        startedAt: string;
    }>;
    gaps: Array<{
        message: string;
        severity: 'high' | 'medium' | 'low';
    }>;
    upcomingActions: Array<{
        id: string;
        title: string;
        type: string;
        priority: string;
    }>;
    recentDeliverables: Array<{
        id: string;
        type: string;
        title: string;
        quality: number;
        createdAt: string;
    }>;
}

interface SidebarSection {
    id: string;
    title: string;
    icon: typeof Activity;
}

const SECTIONS: SidebarSection[] = [
    { id: 'overview', title: 'Overview', icon: Activity },
    { id: 'autopilot', title: 'AI Autopilot', icon: Zap },
    { id: 'operations', title: 'Operations', icon: Clock },
    { id: 'actions', title: 'Upcoming', icon: Play },
    { id: 'gaps', title: 'Gap Radar', icon: AlertTriangle },
    { id: 'deliverables', title: 'Deliverables', icon: TrendingUp },
];

export default function CommandCenterPage() {
    const params = useParams();
    const router = useRouter();
    const productId = params.productId as string;
    const { token } = useAuthStore();
    const { showError: showCreditError } = useCreditErrorStore();
    const { isMobile, isTablet } = useResponsive();

    const [data, setData] = useState<CommandCenterData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [runningAnalysis, setRunningAnalysis] = useState(false);
    const [activeSection, setActiveSection] = useState('overview');
    const pollingRef = useRef<NodeJS.Timeout | null>(null);
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);

    const fetchData = useCallback(async (showLoadingState = true) => {
        try {
            if (showLoadingState && !data) setLoading(true);
            const response = await fetch(
                `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/projects/${productId}/command-center`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            if (!response.ok) throw new Error('Failed to fetch command center data');
            const result = await response.json();

            // Redirect chatMode projects to the chat view
            if (result.data?.project?.chatMode) {
                router.push(`/chat/${productId}`);
                return;
            }

            setData(result.data);
            setError(null);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [productId, token, data]);

    const runAnalysis = async () => {
        if (!data?.project.workspaceId) return;

        try {
            setRunningAnalysis(true);
            const response = await fetch(
                `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/autonomous/workspaces/${data.project.workspaceId}/director/run-cycle`,
                {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${token}`,
                        'Content-Type': 'application/json',
                    },
                }
            );

            if (!response.ok) {
                const err = await response.json();

                if (response.status === 402 || err.code === 'INSUFFICIENT_CREDITS') {
                    showCreditError({
                        required: err.details?.required,
                        available: err.details?.available,
                    });
                    return;
                }

                throw new Error(err.error || 'Failed to run analysis');
            }

            toast.success('Analysis started!', {
                description: 'AI is analyzing your project. Results will appear shortly.',
            });

            await fetchData(false);
        } catch (err: any) {
            console.error('Run analysis error:', err.message);
            toast.error('Analysis Failed', {
                description: err.message || 'Failed to run analysis. Please try again.',
            });
        } finally {
            setRunningAnalysis(false);
        }
    };

    // Initial fetch
    useEffect(() => {
        if (token) fetchData();
    }, [productId, token]);

    // Auto-refresh polling (30 seconds)
    useEffect(() => {
        if (!token || !data) return;

        const startPolling = () => {
            pollingRef.current = setInterval(() => {
                fetchData(false);
            }, 30000);
        };

        const stopPolling = () => {
            if (pollingRef.current) {
                clearInterval(pollingRef.current);
                pollingRef.current = null;
            }
        };

        const handleVisibilityChange = () => {
            if (document.hidden) {
                stopPolling();
            } else {
                fetchData(false);
                startPolling();
            }
        };

        startPolling();
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            stopPolling();
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [token, data, fetchData]);

    // Scrollspy: track which section is in view
    useEffect(() => {
        const container = scrollContainerRef.current;
        if (!container || isMobile || isTablet) return;

        const handleScroll = () => {
            const sectionIds = SECTIONS.map(s => s.id);
            let current = sectionIds[0];

            for (const id of sectionIds) {
                const el = document.getElementById(`cc-section-${id}`);
                if (el) {
                    const rect = el.getBoundingClientRect();
                    if (rect.top <= 160) {
                        current = id;
                    }
                }
            }
            setActiveSection(current);
        };

        container.addEventListener('scroll', handleScroll);
        return () => container.removeEventListener('scroll', handleScroll);
    }, [isMobile, isTablet, data]);

    const scrollToSection = (sectionId: string) => {
        const el = document.getElementById(`cc-section-${sectionId}`);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            setActiveSection(sectionId);
        }
    };

    if (loading) {
        return <LoadingScreen animation={<GenericAnimation />} text="Initializing command center..." />;
    }

    if (error || !data) {
        return (
            <div style={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'var(--surface-lv1)',
                color: 'var(--error)',
            }}>
                {error || 'Failed to load Command Center'}
            </div>
        );
    }

    const { project, missionControl, activeOperations, gaps, upcomingActions, recentDeliverables } = data;

    const getHealthColor = (score: number) => {
        if (score >= 80) return 'var(--success-dark)';
        if (score >= 50) return 'var(--warning)';
        return 'var(--error)';
    };

    const getHealthBg = (score: number) => {
        if (score >= 80) return 'var(--success-bg)';
        if (score >= 50) return 'var(--warning-bg)';
        return 'var(--error-bg)';
    };

    const showSidebar = !isMobile && !isTablet;

    return (
        <div style={{
            minHeight: '100vh',
            backgroundColor: 'var(--surface-lv1)',
            display: 'flex',
            flexDirection: 'column',
        }}>
            {/* Header */}
            <div style={{
                backgroundColor: 'var(--paper)',
                borderBottom: '1px solid var(--whisper)',
                padding: isMobile ? '12px 16px' : '16px 24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: isMobile ? 'wrap' : 'nowrap',
                gap: isMobile ? 12 : 0,
                boxShadow: 'var(--shadow-sm)',
                flexShrink: 0,
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <button
                        onClick={() => router.push(`/office/${productId}`)}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '6px 10px',
                            backgroundColor: 'transparent',
                            border: '1px solid var(--whisper)',
                            borderRadius: 6,
                            cursor: 'pointer',
                            fontSize: 13,
                            color: 'var(--stone)',
                            transition: 'all 0.2s',
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = 'var(--surface-lv1)';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                    >
                        <ArrowLeft style={{ width: 14, height: 14 }} />
                        Back
                    </button>
                    <div>
                        <h1 style={{ fontSize: 18, fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
                            Command Center
                        </h1>
                        <p style={{ fontSize: 12, color: 'var(--text-tertiary)', margin: '4px 0 0' }}>
                            {project.name}
                        </p>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <button
                        onClick={() => fetchData()}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '8px 14px',
                            backgroundColor: 'var(--paper)',
                            border: '1px solid var(--whisper)',
                            borderRadius: 8,
                            color: 'var(--stone)',
                            cursor: 'pointer',
                            fontSize: 13,
                            transition: 'all 0.2s',
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = 'var(--surface-lv1)';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'var(--paper)';
                        }}
                    >
                        <RefreshCw size={14} />
                        Refresh
                    </button>

                    <button
                        id="cc-run-analysis"
                        onClick={runAnalysis}
                        disabled={runningAnalysis}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '8px 14px',
                            backgroundColor: runningAnalysis ? 'var(--whisper)' : 'var(--accent)',
                            border: 'none',
                            borderRadius: 8,
                            color: runningAnalysis ? 'var(--stone)' : 'var(--paper)',
                            cursor: runningAnalysis ? 'not-allowed' : 'pointer',
                            fontSize: 13,
                            fontWeight: 500,
                            transition: 'all 0.2s',
                        }}
                        onMouseEnter={(e) => {
                            if (!runningAnalysis) {
                                e.currentTarget.style.backgroundColor = 'var(--accent-hover)';
                                e.currentTarget.style.boxShadow = 'var(--shadow-md)';
                            }
                        }}
                        onMouseLeave={(e) => {
                            if (!runningAnalysis) {
                                e.currentTarget.style.backgroundColor = 'var(--accent)';
                                e.currentTarget.style.boxShadow = 'none';
                            }
                        }}
                    >
                        {runningAnalysis ? (
                            <>
                                <InlineSpinner size="sm" />
                                Running...
                            </>
                        ) : (
                            <>
                                <Play size={14} />
                                Run Analysis Now
                            </>
                        )}
                    </button>

                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '6px 12px',
                        backgroundColor: project.isAutonomous ? 'var(--success-bg)' : 'var(--error-bg)',
                        border: `1px solid ${project.isAutonomous ? 'var(--success-border)' : 'var(--error-border)'}`,
                        borderRadius: 20,
                    }}>
                        <span style={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            backgroundColor: project.isAutonomous ? 'var(--success-dark)' : 'var(--error)',
                        }} />
                        <span style={{ fontSize: 12, fontWeight: 500, color: project.isAutonomous ? 'var(--success-dark)' : 'var(--error)' }}>
                            {project.isAutonomous ? 'Autonomous' : 'Manual'}
                        </span>
                    </div>
                </div>
            </div>

            {/* Body: Sidebar + Content */}
            <div style={{
                flex: 1,
                display: 'flex',
                overflow: 'hidden',
            }}>
                {/* Sidebar */}
                {showSidebar && (
                    <nav style={{
                        width: 200,
                        flexShrink: 0,
                        backgroundColor: 'var(--paper)',
                        borderRight: '1px solid var(--whisper)',
                        padding: '16px 8px',
                        overflowY: 'auto',
                    }}>
                        <div style={{
                            fontSize: 10,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.08em',
                            color: 'var(--stone)',
                            padding: '8px 12px 12px',
                        }}>
                            Navigation
                        </div>
                        {SECTIONS.map(section => {
                            const Icon = section.icon;
                            const isActive = activeSection === section.id;
                            return (
                                <button
                                    key={section.id}
                                    onClick={() => scrollToSection(section.id)}
                                    style={{
                                        width: '100%',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 10,
                                        padding: '10px 12px',
                                        border: 'none',
                                        borderLeft: `3px solid ${isActive ? 'var(--accent)' : 'transparent'}`,
                                        borderRadius: 8,
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        fontSize: 13,
                                        fontWeight: isActive ? 600 : 400,
                                        color: isActive ? 'var(--ink)' : 'var(--stone)',
                                        backgroundColor: isActive ? '#f0f4ff' : 'transparent',
                                        transition: '0.15s',
                                    }}
                                >
                                    <Icon
                                        size={15}
                                        style={{
                                            color: isActive ? 'var(--accent)' : 'var(--stone)',
                                            flexShrink: 0,
                                        }}
                                    />
                                    <span style={{
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                    }}>
                                        {section.title}
                                    </span>
                                </button>
                            );
                        })}
                    </nav>
                )}

                {/* Scrollable Content */}
                <div
                    ref={scrollContainerRef}
                    style={{
                        flex: 1,
                        overflowY: 'auto',
                        padding: isMobile ? 16 : 24,
                    }}
                >
                    {/* Stats Grid */}
                    <div id="cc-section-overview" style={{
                        display: 'grid',
                        gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : isTablet ? 'repeat(3, 1fr)' : 'repeat(5, 1fr)',
                        gap: 16,
                        marginBottom: 24,
                    }}>
                        {/* Health Score */}
                        <div id="cc-health-score" style={{
                            backgroundColor: getHealthBg(missionControl.healthScore),
                            border: `1px solid ${getHealthColor(missionControl.healthScore)}33`,
                            borderRadius: 12,
                            padding: 20,
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                                <Activity size={16} style={{ color: getHealthColor(missionControl.healthScore) }} />
                                <span style={{ fontSize: 12, color: 'var(--stone)', fontWeight: 500 }}>Health Score</span>
                                <InfoTooltip content={TOOLTIP_CONTENT.healthScore} />
                            </div>
                            <div style={{
                                fontSize: 32,
                                fontWeight: 700,
                                color: getHealthColor(missionControl.healthScore),
                            }}>
                                {missionControl.healthScore}%
                            </div>
                        </div>

                        {/* Tasks */}
                        <div id="cc-tasks" style={{
                            backgroundColor: 'var(--paper)',
                            border: '1px solid var(--whisper)',
                            borderRadius: 12,
                            padding: 20,
                            boxShadow: 'var(--shadow-sm)',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                                <Target size={16} style={{ color: 'var(--accent)' }} />
                                <span style={{ fontSize: 12, color: 'var(--stone)', fontWeight: 500 }}>Tasks</span>
                                <InfoTooltip content={TOOLTIP_CONTENT.tasks} />
                            </div>
                            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--ink)' }}>
                                {missionControl.completedTasks}/{missionControl.totalTasks}
                            </div>
                            <div style={{
                                marginTop: 8,
                                height: 4,
                                backgroundColor: 'var(--whisper)',
                                borderRadius: 2,
                            }}>
                                <div style={{
                                    width: `${missionControl.taskCompletionRate}%`,
                                    height: '100%',
                                    backgroundColor: 'var(--accent)',
                                    borderRadius: 2,
                                }} />
                            </div>
                        </div>

                        {/* Deliverables */}
                        <div id="cc-deliverables" style={{
                            backgroundColor: 'var(--paper)',
                            border: '1px solid var(--whisper)',
                            borderRadius: 12,
                            padding: 20,
                            boxShadow: 'var(--shadow-sm)',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                                <FileText size={16} style={{ color: '#0891b2' }} />
                                <span style={{ fontSize: 12, color: 'var(--stone)', fontWeight: 500 }}>Deliverables</span>
                                <InfoTooltip content={TOOLTIP_CONTENT.deliverables} />
                            </div>
                            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--ink)' }}>
                                {missionControl.totalDeliverables}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>
                                Avg Quality: {missionControl.avgDeliverableQuality}%
                            </div>
                        </div>

                        {/* Active */}
                        <div style={{
                            backgroundColor: 'var(--paper)',
                            border: '1px solid var(--whisper)',
                            borderRadius: 12,
                            padding: 20,
                            boxShadow: 'var(--shadow-sm)',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                                <Zap size={16} style={{ color: 'var(--warning)' }} />
                                <span style={{ fontSize: 12, color: 'var(--stone)', fontWeight: 500 }}>Active</span>
                            </div>
                            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--ink)' }}>
                                {missionControl.inProgressTasks}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>
                                {missionControl.pendingTasks} pending
                            </div>
                        </div>

                        {/* Agents */}
                        <div style={{
                            backgroundColor: 'var(--paper)',
                            border: '1px solid var(--whisper)',
                            borderRadius: 12,
                            padding: 20,
                            boxShadow: 'var(--shadow-sm)',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                                <Users size={16} style={{ color: 'var(--success-dark)' }} />
                                <span style={{ fontSize: 12, color: 'var(--stone)', fontWeight: 500 }}>Agents</span>
                            </div>
                            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--ink)' }}>
                                {missionControl.totalAgents}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>
                                Team members
                            </div>
                        </div>
                    </div>

                    {/* Content Sections */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                        {/* AI Autopilot */}
                        <div id="cc-section-autopilot" style={{
                            backgroundColor: 'var(--paper)',
                            border: '1px solid var(--whisper)',
                            borderRadius: 12,
                            padding: 20,
                            boxShadow: 'var(--shadow-sm)',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: data.autonomousStatus.enabled ? 16 : 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                    <div style={{
                                        width: 36,
                                        height: 36,
                                        borderRadius: 8,
                                        backgroundColor: data.autonomousStatus.enabled ? 'var(--success-bg)' : 'var(--surface-lv1)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                    }}>
                                        <Zap size={18} style={{ color: data.autonomousStatus.enabled ? 'var(--success-dark)' : 'var(--text-tertiary)' }} />
                                    </div>
                                    <div>
                                        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>AI autopilot</div>
                                        {!data.autonomousStatus.enabled && (
                                            <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 2 }}>
                                                Let AI work autonomously on your project
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <span style={{
                                    fontSize: 11,
                                    fontWeight: 500,
                                    padding: '6px 12px',
                                    borderRadius: 16,
                                    backgroundColor: data.autonomousStatus.enabled ? 'var(--success-bg)' : 'var(--surface-lv1)',
                                    color: data.autonomousStatus.enabled ? 'var(--success-dark)' : 'var(--text-tertiary)',
                                }}>
                                    {data.autonomousStatus.enabled ? '● Active' : 'Disabled'}
                                </span>
                            </div>
                            {data.autonomousStatus.enabled && (
                                <div style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 8,
                                    padding: 12,
                                    backgroundColor: 'var(--surface-lv1)',
                                    borderRadius: 8,
                                    fontSize: 12,
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <span style={{ color: 'var(--text-tertiary)' }}>Phase</span>
                                        <span style={{ fontWeight: 500, color: 'var(--ink)', textTransform: 'capitalize' }}>{data.autonomousStatus.phase}</span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <span style={{ color: 'var(--text-tertiary)' }}>Last Cycle</span>
                                        <span style={{ fontWeight: 500, color: 'var(--ink)' }}>
                                            {data.autonomousStatus.lastCycleAt
                                                ? new Date(data.autonomousStatus.lastCycleAt).toLocaleTimeString()
                                                : '—'}
                                        </span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <span style={{ color: 'var(--text-tertiary)' }}>Interval</span>
                                        <span style={{ fontWeight: 500, color: 'var(--ink)' }}>Every {data.autonomousStatus.cycleInterval}h</span>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Two Column: Operations + Actions | Gaps + Deliverables */}
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: isMobile || isTablet ? '1fr' : '1fr 1fr',
                            gap: 20,
                        }}>
                            {/* Left Column */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                                {/* Active Operations */}
                                <div id="cc-section-operations" style={{
                                    backgroundColor: 'var(--paper)',
                                    border: '1px solid var(--whisper)',
                                    borderRadius: 12,
                                    padding: 20,
                                    boxShadow: 'var(--shadow-sm)',
                                }}>
                                    <h2 style={{
                                        fontSize: 14,
                                        fontWeight: 600,
                                        color: 'var(--ink)',
                                        margin: '0 0 16px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                    }}>
                                        <Clock size={16} style={{ color: 'var(--warning)' }} />
                                        Active operations
                                    </h2>
                                    {activeOperations.length > 0 ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                            {activeOperations.map(op => (
                                                <div key={op.id} style={{
                                                    padding: 14,
                                                    backgroundColor: 'var(--accent-bg)',
                                                    border: '1px solid var(--accent-border)',
                                                    borderRadius: 8,
                                                }}>
                                                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>{op.title}</div>
                                                    {op.agent && (
                                                        <div style={{ fontSize: 12, color: 'var(--stone)', marginTop: 4 }}>
                                                            🤖 {op.agent.name} ({op.agent.role})
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div style={{ color: 'var(--text-tertiary)', fontSize: 13, fontStyle: 'italic' }}>
                                            No active operations
                                        </div>
                                    )}
                                </div>

                                {/* Upcoming Actions */}
                                <div id="cc-section-actions" style={{
                                    backgroundColor: 'var(--paper)',
                                    border: '1px solid var(--whisper)',
                                    borderRadius: 12,
                                    padding: 20,
                                    boxShadow: 'var(--shadow-sm)',
                                }}>
                                    <h2 style={{
                                        fontSize: 14,
                                        fontWeight: 600,
                                        color: 'var(--ink)',
                                        margin: '0 0 16px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                    }}>
                                        <Play size={16} style={{ color: 'var(--accent)' }} />
                                        Upcoming actions
                                    </h2>
                                    {upcomingActions.length > 0 ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                            {upcomingActions.map(action => (
                                                <div key={action.id} style={{
                                                    padding: 12,
                                                    backgroundColor: 'var(--surface-lv1)',
                                                    border: '1px solid var(--whisper)',
                                                    borderRadius: 8,
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                }}>
                                                    <span style={{ fontSize: 13, color: 'var(--ink)' }}>{action.title}</span>
                                                    <span style={{
                                                        fontSize: 11,
                                                        padding: '2px 8px',
                                                        backgroundColor: 'var(--whisper)',
                                                        borderRadius: 4,
                                                        color: 'var(--stone)',
                                                    }}>
                                                        {action.type}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div style={{ color: 'var(--text-tertiary)', fontSize: 13, fontStyle: 'italic' }}>
                                            No pending actions
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Right Column */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                                {/* Gap Radar */}
                                <div id="cc-section-gaps" style={{
                                    backgroundColor: 'var(--paper)',
                                    border: '1px solid var(--whisper)',
                                    borderRadius: 12,
                                    padding: 20,
                                    boxShadow: 'var(--shadow-sm)',
                                }}>
                                    <h2 style={{
                                        fontSize: 14,
                                        fontWeight: 600,
                                        color: 'var(--ink)',
                                        margin: '0 0 16px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                    }}>
                                        <AlertTriangle size={16} style={{ color: gaps.length > 0 ? 'var(--warning)' : 'var(--success-dark)' }} />
                                        Gap radar
                                    </h2>
                                    {gaps.length > 0 ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                            {gaps.map((gap, idx) => {
                                                const getSeverityColors = () => {
                                                    switch (gap.severity) {
                                                        case 'high': return { bg: 'var(--error-bg)', border: 'var(--error-border)', text: 'var(--error)' };
                                                        case 'medium': return { bg: 'var(--warning-bg)', border: 'var(--warning-border)', text: 'var(--warning-dark)' };
                                                        default: return { bg: 'var(--surface-lv1)', border: 'var(--whisper)', text: 'var(--stone)' };
                                                    }
                                                };
                                                const colors = getSeverityColors();
                                                return (
                                                    <div key={idx} style={{
                                                        padding: 12,
                                                        backgroundColor: colors.bg,
                                                        border: `1px solid ${colors.border}`,
                                                        borderRadius: 8,
                                                        fontSize: 13,
                                                        color: colors.text,
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 8,
                                                    }}>
                                                        <AlertCircle size={14} />
                                                        {gap.message}
                                                        <span style={{
                                                            marginLeft: 'auto',
                                                            fontSize: 11,
                                                            fontWeight: 500,
                                                            textTransform: 'uppercase',
                                                            opacity: 0.8,
                                                        }}>{gap.severity}</span>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div style={{
                                            padding: 14,
                                            backgroundColor: 'var(--success-bg)',
                                            border: '1px solid var(--success-border)',
                                            borderRadius: 8,
                                            fontSize: 13,
                                            color: 'var(--success-dark)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 8,
                                        }}>
                                            <CheckCircle2 size={16} />
                                            No gaps detected - project looks healthy!
                                        </div>
                                    )}
                                </div>

                                {/* Recent Deliverables */}
                                <div id="cc-section-deliverables" style={{
                                    backgroundColor: 'var(--paper)',
                                    border: '1px solid var(--whisper)',
                                    borderRadius: 12,
                                    padding: 20,
                                    boxShadow: 'var(--shadow-sm)',
                                }}>
                                    <h2 style={{
                                        fontSize: 14,
                                        fontWeight: 600,
                                        color: 'var(--ink)',
                                        margin: '0 0 16px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                    }}>
                                        <TrendingUp size={16} style={{ color: '#0891b2' }} />
                                        Recent deliverables
                                    </h2>
                                    {recentDeliverables.length > 0 ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                            {recentDeliverables.map(d => (
                                                <div key={d.id} style={{
                                                    padding: 12,
                                                    backgroundColor: 'var(--surface-lv1)',
                                                    border: '1px solid var(--whisper)',
                                                    borderRadius: 8,
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                }}>
                                                    <div>
                                                        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>{d.title}</div>
                                                        <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{d.type}</div>
                                                    </div>
                                                    <span style={{
                                                        fontSize: 12,
                                                        padding: '4px 10px',
                                                        backgroundColor: getHealthBg(d.quality || 70),
                                                        color: getHealthColor(d.quality || 70),
                                                        borderRadius: 12,
                                                        fontWeight: 500,
                                                    }}>
                                                        {d.quality || 70}%
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div style={{ color: 'var(--text-tertiary)', fontSize: 13, fontStyle: 'italic' }}>
                                            No deliverables yet
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Onboarding Tour */}
            <SpotlightTour
                steps={COMMAND_CENTER_TOUR_STEPS}
                storageKey={`command-center-tour-${productId}`}
            />
        </div>
    );
}
