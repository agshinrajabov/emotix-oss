'use client';

import React, { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { analyticsApi } from '@/lib/api/analytics';
import { digitalOfficeApi } from '@/lib/api/digitalOffice';
import { wsClient } from '@/lib/websocket';
import {
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
} from 'recharts';
import {
    ListTodo,
    Download,
    Target,
    Zap,
    ArrowLeft,
} from 'lucide-react';
import { LoadingScreen, GenericAnimation } from '@/components/loading';

// Design System Colors
const COLORS = {
    primary: '#6172f3',
    success: '#16a34a',
    warning: '#f59e0b',
    danger: '#dc2626',
    info: '#2563eb',
    secondary: '#636466',
    border: '#e7e7e9',
    bg: '#f8f8f8',
    white: '#ffffff',
    text: '#0f1013',
    textSecondary: '#636466',
};

const STATUS_COLORS = {
    completed: '#16a34a',
    in_progress: '#2563eb',
    pending: '#6b7280',
    blocked: '#dc2626',
    pending_approval: '#d97706',
};

export default function ProjectAnalyticsPage() {
    const params = useParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const productId = params.productId as string;

    // Check chatMode and redirect
    const { data: officeData } = useQuery({
        queryKey: ['digital-office', productId],
        queryFn: () => digitalOfficeApi.getOffice(productId),
        enabled: !!productId,
    });

    useEffect(() => {
        if (officeData?.project?.chatMode) {
            router.push(`/chat/${productId}`);
        }
    }, [officeData, router, productId]);

    const { data: analytics, isLoading, error } = useQuery({
        queryKey: ['analytics', 'project', productId],
        queryFn: () => analyticsApi.getProjectAnalytics(productId),
        enabled: !!productId,
        refetchInterval: 30000,
    });

    // WebSocket real-time updates
    useEffect(() => {
        if (!productId) return;

        const handleAnalyticsUpdate = (data: any) => {
            // If the update is for this project, invalidate
            if (data.projectId === productId || !data.projectId) {
                queryClient.invalidateQueries({
                    queryKey: ['analytics', 'project', productId]
                });
            }
        };

        wsClient.getSocket()?.on('analytics_update', handleAnalyticsUpdate);

        return () => {
            wsClient.getSocket()?.off('analytics_update', handleAnalyticsUpdate);
        };
    }, [productId, queryClient]);

    const handleExport = async () => {
        if (!productId) return;
        try {
            const blob = await analyticsApi.exportProjectAnalytics(productId);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `project-analytics-${productId}-${new Date().toISOString()}.csv`;
            a.click();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Export failed', err);
        }
    };

    if (isLoading) {
        return <LoadingScreen animation={<GenericAnimation />} text="Crunching the numbers..." />;
    }

    if (error || !analytics) {
        return (
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '100vh',
                backgroundColor: COLORS.bg
            }}>
                <div style={{ textAlign: 'center', padding: '24px' }}>
                    <p style={{ fontSize: '14px', fontFamily: 'Inter, sans-serif', color: COLORS.danger, marginBottom: '12px' }}>
                        Failed to load analytics
                    </p>
                    <button
                        onClick={() => router.back()}
                        style={{
                            padding: '8px 16px',
                            backgroundColor: COLORS.primary,
                            color: COLORS.white,
                            borderRadius: '8px',
                            border: 'none',
                            cursor: 'pointer',
                            fontSize: '13px',
                            fontWeight: 500,
                        }}
                    >
                        Go Back
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div style={{ fontFamily: 'Inter, sans-serif' }}>
            {/* Action Bar */}
            <div style={{
                backgroundColor: '#fff',
                borderBottom: '1px solid #e7e7e9',
                padding: '16px 24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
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
                            border: '1px solid #e7e7e9',
                            borderRadius: 6,
                            cursor: 'pointer',
                            fontSize: 13,
                            color: '#636466',
                        }}
                    >
                        <ArrowLeft style={{ width: 14, height: 14 }} />
                        Back
                    </button>

                    <div>
                        <h1 style={{
                            fontSize: 18,
                            fontWeight: 600,
                            color: '#0f1013',
                            margin: 0,
                        }}>
                            Project Analytics
                        </h1>
                        <p style={{
                            fontSize: 12,
                            color: '#939395',
                            margin: '4px 0 0 0',
                        }}>
                            Performance metrics and insights
                        </p>
                    </div>
                </div>

                <button
                    onClick={handleExport}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 16px',
                        backgroundColor: '#fff',
                        border: '1px solid #e7e7e9',
                        borderRadius: 8,
                        fontSize: 14,
                        fontWeight: 500,
                        color: '#0f1013',
                        cursor: 'pointer',
                    }}
                >
                    <Download style={{ width: 16, height: 16, color: '#636466' }} />
                    Export CSV
                </button>
            </div>

            {/* Main Content - Grid Layout */}
            <main style={{
                display: 'grid',
                gridTemplateColumns: '300px 1fr',
                gap: 24,
                padding: 24,
                minHeight: 'calc(100vh - 73px)',
                backgroundColor: COLORS.bg,
            }}>
                {/* Left Sidebar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {/* Overview Stats */}
                    <aside style={{
                        backgroundColor: '#fff',
                        border: '1px solid #e7e7e9',
                        borderRadius: 12,
                        padding: 16,
                    }}>
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            marginBottom: 16,
                        }}>
                            <Target style={{ width: 16, height: 16, color: '#636466' }} />
                            <h2 style={{ fontSize: 14, fontWeight: 600, color: '#0f1013', margin: 0 }}>
                                Overview
                            </h2>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            <SidebarStat
                                label="Agents Active"
                                value={analytics.overview.totalAgents}
                                color={COLORS.info}
                            />
                            <SidebarStat
                                label="Total Tasks"
                                value={analytics.overview.totalTasks}
                                color={COLORS.primary}
                            />
                            <SidebarStat
                                label="Completion Rate"
                                value={`${analytics.taskMetrics.completionRate}%`}
                                color={COLORS.success}
                            />
                            <SidebarStat
                                label="Credits Used"
                                value={Number(analytics.costMetrics.totalCost).toFixed(0)}
                                color={COLORS.warning}
                            />
                        </div>
                    </aside>

                    {/* Task Status Breakdown */}
                    <aside style={{
                        backgroundColor: '#fff',
                        border: '1px solid #e7e7e9',
                        borderRadius: 12,
                        padding: 16,
                    }}>
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            marginBottom: 16,
                        }}>
                            <ListTodo style={{ width: 16, height: 16, color: '#636466' }} />
                            <h2 style={{ fontSize: 14, fontWeight: 600, color: '#0f1013', margin: 0 }}>
                                Task Status
                            </h2>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {[
                                { label: 'Completed', value: analytics.taskMetrics.statusBreakdown.completed, color: STATUS_COLORS.completed },
                                { label: 'In Progress', value: analytics.taskMetrics.statusBreakdown.in_progress, color: STATUS_COLORS.in_progress },
                                { label: 'Pending', value: analytics.taskMetrics.statusBreakdown.pending, color: STATUS_COLORS.pending },
                                { label: 'Blocked', value: analytics.taskMetrics.statusBreakdown.blocked, color: STATUS_COLORS.blocked },
                            ].map((item) => (
                                <div key={item.label} style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '8px 0',
                                    borderBottom: '1px solid #f0f0f1',
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: item.color }} />
                                        <span style={{ fontSize: 13, color: '#636466' }}>{item.label}</span>
                                    </div>
                                    <span style={{ fontSize: 14, fontWeight: 600, color: '#0f1013' }}>{item.value}</span>
                                </div>
                            ))}
                        </div>
                    </aside>

                    {/* Priority Breakdown */}
                    <aside style={{
                        backgroundColor: '#fff',
                        border: '1px solid #e7e7e9',
                        borderRadius: 12,
                        padding: 16,
                    }}>
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            marginBottom: 16,
                        }}>
                            <Zap style={{ width: 16, height: 16, color: '#636466' }} />
                            <h2 style={{ fontSize: 14, fontWeight: 600, color: '#0f1013', margin: 0 }}>
                                Priority
                            </h2>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {[
                                { label: 'Urgent', value: analytics.taskMetrics.priorityBreakdown.urgent, color: '#dc2626' },
                                { label: 'High', value: analytics.taskMetrics.priorityBreakdown.high, color: '#f59e0b' },
                                { label: 'Medium', value: analytics.taskMetrics.priorityBreakdown.medium, color: '#2563eb' },
                                { label: 'Low', value: analytics.taskMetrics.priorityBreakdown.low, color: '#6b7280' },
                            ].map((item) => (
                                <div key={item.label} style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '8px 0',
                                    borderBottom: '1px solid #f0f0f1',
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: item.color }} />
                                        <span style={{ fontSize: 13, color: '#636466' }}>{item.label}</span>
                                    </div>
                                    <span style={{ fontSize: 14, fontWeight: 600, color: '#0f1013' }}>{item.value}</span>
                                </div>
                            ))}
                        </div>
                    </aside>
                </div>

                {/* Right Column - Main Content */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                    {/* Timeline Chart */}
                    <ChartContainer title="Project Velocity" subtitle="Task throughput over the last 30 days">
                        <ResponsiveContainer width="100%" height={300}>
                            <LineChart data={analytics.timelineData}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={COLORS.border} />
                                <XAxis
                                    dataKey="date"
                                    tick={{ fontSize: 11 }}
                                    axisLine={false}
                                    tickLine={false}
                                    tickFormatter={(val) => new Date(val).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                />
                                <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                                <Tooltip
                                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                />
                                <Legend verticalAlign="top" align="right" />
                                <Line
                                    type="monotone"
                                    dataKey="tasksCompleted"
                                    stroke={COLORS.success}
                                    strokeWidth={3}
                                    name="Completed"
                                    dot={{ r: 4, fill: COLORS.success, strokeWidth: 2, stroke: COLORS.white }}
                                    activeDot={{ r: 6 }}
                                />
                                <Line
                                    type="monotone"
                                    dataKey="tasksCreated"
                                    stroke={COLORS.info}
                                    strokeWidth={3}
                                    name="Created"
                                    dot={{ r: 4, fill: COLORS.info, strokeWidth: 2, stroke: COLORS.white }}
                                />
                            </LineChart>
                        </ResponsiveContainer>
                    </ChartContainer>

                    {/* Agent Performance Table */}
                    <ChartContainer title="Agent Performance" subtitle="Efficiency and throughput scores">
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                                <thead>
                                    <tr style={{ textAlign: 'left', borderBottom: `1px solid ${COLORS.border}` }}>
                                        <th style={{ padding: '12px 8px', fontWeight: 600 }}>Agent</th>
                                        <th style={{ padding: '12px 8px', fontWeight: 600 }}>Role</th>
                                        <th style={{ padding: '12px 8px', fontWeight: 600, textAlign: 'center' }}>Tasks</th>
                                        <th style={{ padding: '12px 8px', fontWeight: 600, textAlign: 'center' }}>Success Rate</th>
                                        <th style={{ padding: '12px 8px', fontWeight: 600, textAlign: 'right' }}>Efficiency</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {analytics.agentMetrics.map((agent) => (
                                        <tr key={agent.agentId} style={{ borderBottom: `1px solid ${COLORS.border}` }}>
                                            <td style={{ padding: '16px 8px', fontWeight: 500 }}>{agent.agentName}</td>
                                            <td style={{ padding: '16px 8px', color: COLORS.textSecondary }}>{agent.role}</td>
                                            <td style={{ padding: '16px 8px', textAlign: 'center' }}>{agent.tasksCompleted}</td>
                                            <td style={{ padding: '16px 8px', textAlign: 'center' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                                                    <div style={{ width: '48px', height: '6px', backgroundColor: '#e5e7eb', borderRadius: '3px' }}>
                                                        <div style={{ width: `${agent.successRate}%`, height: '100%', backgroundColor: COLORS.success, borderRadius: '3px' }} />
                                                    </div>
                                                    <span style={{ fontWeight: 600, color: COLORS.success }}>{agent.successRate}%</span>
                                                </div>
                                            </td>
                                            <td style={{ padding: '16px 8px', textAlign: 'right', fontWeight: 600 }}>
                                                {agent.efficiencyScore.toFixed(1)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </ChartContainer>
                </div>
            </main>
        </div>
    );
}

// Sub-components
function SidebarStat({ label, value, color }: { label: string; value: string | number; color: string }) {
    return (
        <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 12px',
            backgroundColor: '#f8f8f8',
            borderRadius: 8,
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: color }} />
                <span style={{ fontSize: 13, color: '#636466' }}>{label}</span>
            </div>
            <span style={{ fontSize: 15, fontWeight: 600, color: '#0f1013' }}>{value}</span>
        </div>
    );
}

function ChartContainer({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
    return (
        <div style={{
            padding: '24px',
            backgroundColor: COLORS.white,
            borderRadius: '16px',
            border: `1px solid ${COLORS.border}`,
            boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
        }}>
            <div style={{ marginBottom: '24px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 600, color: COLORS.text, margin: 0 }}>{title}</h3>
                <p style={{ fontSize: '13px', color: COLORS.textSecondary, marginTop: '4px' }}>{subtitle}</p>
            </div>
            {children}
        </div>
    );
}
