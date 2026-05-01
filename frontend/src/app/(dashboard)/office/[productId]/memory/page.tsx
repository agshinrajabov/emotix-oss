'use client';

import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { digitalOfficeApi } from '@/lib/api/digitalOffice';
import { apiClient } from '@/lib/api/client';
import {
    ArrowLeft,
    Brain,
    Lightbulb,
    FileText,
    CheckCircle,
    MessageSquare,
    Star,
    Calendar,
    Tag,
    Search
} from 'lucide-react';
import { LoadingScreen, GenericAnimation, InlineSpinner } from '@/components/loading';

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

const MEMORY_TYPE_ICONS: Record<string, React.ReactNode> = {
    'project_insight': <Lightbulb style={{ width: 14, height: 14 }} />,
    'task_pattern': <FileText style={{ width: 14, height: 14 }} />,
    'decision': <CheckCircle style={{ width: 14, height: 14 }} />,
    'feedback': <MessageSquare style={{ width: 14, height: 14 }} />,
    'best_practice': <Star style={{ width: 14, height: 14 }} />,
};

const MEMORY_TYPE_COLORS: Record<string, string> = {
    'project_insight': '#6172f3',
    'task_pattern': '#16a34a',
    'decision': '#f59e0b',
    'feedback': '#2563eb',
    'best_practice': '#9333ea',
};

export default function ProjectMemoryPage() {
    const params = useParams();
    const router = useRouter();
    const productId = params.productId as string;

    const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterType, setFilterType] = useState<string>('');

    // Fetch project agents
    const { data: officeData, isLoading: loadingProject } = useQuery({
        queryKey: ['digital-office', productId],
        queryFn: () => digitalOfficeApi.getOffice(productId),
        enabled: !!productId,
    });

    // Fetch memories for selected agent
    const { data: memoriesData, isLoading: loadingMemories } = useQuery({
        queryKey: ['memories', selectedAgentId, filterType],
        queryFn: async () => {
            const params: any = { limit: 100 };
            if (filterType) params.memoryType = filterType;
            const response = await apiClient.get(`/api/memories/agents/${selectedAgentId}`, { params });
            return response.data;
        },
        enabled: !!selectedAgentId,
    });

    // Fetch memory stats for selected agent
    const { data: statsData } = useQuery({
        queryKey: ['memory-stats', selectedAgentId],
        queryFn: async () => {
            const response = await apiClient.get(`/api/memories/agents/${selectedAgentId}/stats`);
            return response.data.data;
        },
        enabled: !!selectedAgentId,
    });

    // Redirect chatMode projects to the chat view
    useEffect(() => {
        if (officeData?.project?.chatMode) {
            router.push(`/chat/${productId}`);
        }
    }, [officeData, router, productId]);

    // Auto-select first agent
    useEffect(() => {
        if (officeData?.agents?.length && !selectedAgentId) {
            setSelectedAgentId(officeData.agents[0].id);
        }
    }, [officeData, selectedAgentId]);

    const memories = memoriesData?.data || [];
    const filteredMemories = memories.filter((m: any) =>
        !searchQuery || m.title?.toLowerCase().includes(searchQuery.toLowerCase()) || m.content?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    if (loadingProject) {
        return <LoadingScreen animation={<GenericAnimation />} text="Loading memories..." />;
    }

    const selectedAgent = officeData?.agents?.find((a: any) => a.id === selectedAgentId);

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
                            Agent Memory
                        </h1>
                        <p style={{
                            fontSize: 12,
                            color: '#939395',
                            margin: '4px 0 0 0',
                        }}>
                            Knowledge and learnings from past tasks
                        </p>
                    </div>
                </div>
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
                    {/* Agent Selector */}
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
                            <Brain style={{ width: 16, height: 16, color: '#636466' }} />
                            <h2 style={{ fontSize: 14, fontWeight: 600, color: '#0f1013', margin: 0 }}>
                                Select Agent
                            </h2>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {officeData?.agents?.map((agent: any) => (
                                <button
                                    key={agent.id}
                                    onClick={() => setSelectedAgentId(agent.id)}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 10,
                                        padding: '10px 12px',
                                        backgroundColor: selectedAgentId === agent.id ? '#f0f3ff' : '#f8f8f8',
                                        border: selectedAgentId === agent.id ? '1px solid #6172f3' : '1px solid transparent',
                                        borderRadius: 8,
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        width: '100%',
                                    }}
                                >
                                    <div style={{
                                        width: 32,
                                        height: 32,
                                        borderRadius: '50%',
                                        backgroundColor: agent.color || '#6172f3',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: '#fff',
                                        fontSize: 12,
                                        fontWeight: 600,
                                    }}>
                                        {agent.name?.charAt(0)?.toUpperCase() || 'A'}
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: 13, fontWeight: 500, color: '#0f1013' }}>
                                            {agent.name}
                                        </div>
                                        <div style={{ fontSize: 11, color: '#939395' }}>
                                            {agent.role}
                                        </div>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </aside>

                    {/* Memory Stats */}
                    {statsData && (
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
                                <Star style={{ width: 16, height: 16, color: '#636466' }} />
                                <h2 style={{ fontSize: 14, fontWeight: 600, color: '#0f1013', margin: 0 }}>
                                    Statistics
                                </h2>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                <SidebarStat label="Total Memories" value={statsData.totalMemories} color={COLORS.primary} />
                                <SidebarStat label="Recent (7d)" value={statsData.recentLearnings} color={COLORS.success} />
                                <SidebarStat label="Avg Importance" value={`${(statsData.avgImportance * 100).toFixed(0)}%`} color={COLORS.warning} />
                                <SidebarStat label="Total Accesses" value={statsData.totalAccesses} color={COLORS.info} />
                            </div>
                        </aside>
                    )}

                    {/* Filter by Type */}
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
                            <Tag style={{ width: 16, height: 16, color: '#636466' }} />
                            <h2 style={{ fontSize: 14, fontWeight: 600, color: '#0f1013', margin: 0 }}>
                                Filter by Type
                            </h2>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {[
                                { value: '', label: 'All Types' },
                                { value: 'project_insight', label: 'Project Insights' },
                                { value: 'task_pattern', label: 'Task Patterns' },
                                { value: 'decision', label: 'Decisions' },
                                { value: 'feedback', label: 'Feedback' },
                                { value: 'best_practice', label: 'Best Practices' },
                            ].map((item) => (
                                <button
                                    key={item.value}
                                    onClick={() => setFilterType(item.value)}
                                    style={{
                                        padding: '8px 12px',
                                        borderRadius: 6,
                                        border: 'none',
                                        backgroundColor: filterType === item.value ? '#f0f3ff' : 'transparent',
                                        color: filterType === item.value ? COLORS.primary : '#636466',
                                        fontSize: 13,
                                        textAlign: 'left',
                                        cursor: 'pointer',
                                        fontWeight: filterType === item.value ? 500 : 400,
                                    }}
                                >
                                    {item.label}
                                </button>
                            ))}
                        </div>
                    </aside>
                </div>

                {/* Right Column - Memory List */}
                <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 16,
                }}>
                    {/* Search Bar */}
                    <div style={{
                        backgroundColor: '#fff',
                        border: '1px solid #e7e7e9',
                        borderRadius: 12,
                        padding: 16,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                    }}>
                        <Search style={{ width: 18, height: 18, color: '#939395' }} />
                        <input
                            type="text"
                            placeholder="Search memories..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            style={{
                                flex: 1,
                                border: 'none',
                                outline: 'none',
                                fontSize: 14,
                                color: '#0f1013',
                            }}
                        />
                    </div>

                    {/* Memory Cards */}
                    <div style={{
                        backgroundColor: '#fff',
                        border: '1px solid #e7e7e9',
                        borderRadius: 12,
                        padding: 20,
                        flex: 1,
                        overflow: 'auto',
                    }}>
                        {loadingMemories ? (
                            <div style={{ textAlign: 'center', padding: 40 }}>
                                <InlineSpinner size="md" />
                            </div>
                        ) : filteredMemories.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: 60, color: '#939395' }}>
                                <Brain style={{ width: 48, height: 48, margin: '0 auto 16px', color: '#e7e7e9' }} />
                                <p style={{ fontSize: 14, margin: 0 }}>No memories found</p>
                                <p style={{ fontSize: 12, margin: '4px 0 0 0' }}>
                                    {selectedAgent?.name} hasn&apos;t learned anything yet
                                </p>
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                {filteredMemories.map((memory: any) => (
                                    <div
                                        key={memory.id}
                                        style={{
                                            padding: 16,
                                            borderRadius: 8,
                                            border: '1px solid #e7e7e9',
                                            backgroundColor: '#fafafa',
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                                            <div style={{
                                                width: 32,
                                                height: 32,
                                                borderRadius: 8,
                                                backgroundColor: `${MEMORY_TYPE_COLORS[memory.memoryType] || '#636466'}15`,
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                color: MEMORY_TYPE_COLORS[memory.memoryType] || '#636466',
                                                flexShrink: 0,
                                            }}>
                                                {MEMORY_TYPE_ICONS[memory.memoryType] || <Brain style={{ width: 14, height: 14 }} />}
                                            </div>
                                            <div style={{ flex: 1 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                                                    <h4 style={{ fontSize: 14, fontWeight: 600, color: '#0f1013', margin: 0 }}>
                                                        {memory.title}
                                                    </h4>
                                                    <span style={{
                                                        fontSize: 10,
                                                        padding: '2px 6px',
                                                        borderRadius: 4,
                                                        backgroundColor: `${MEMORY_TYPE_COLORS[memory.memoryType] || '#636466'}15`,
                                                        color: MEMORY_TYPE_COLORS[memory.memoryType] || '#636466',
                                                    }}>
                                                        {memory.memoryType?.replace('_', ' ')}
                                                    </span>
                                                </div>
                                                <p style={{
                                                    fontSize: 13,
                                                    color: '#636466',
                                                    margin: '0 0 8px 0',
                                                    lineHeight: 1.5,
                                                }}>
                                                    {memory.summary || memory.content?.slice(0, 200)}
                                                </p>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 11, color: '#939395' }}>
                                                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                                        <Calendar style={{ width: 12, height: 12 }} />
                                                        {new Date(memory.createdAt).toLocaleDateString()}
                                                    </span>
                                                    {memory.importance && (
                                                        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                                            <Star style={{ width: 12, height: 12 }} />
                                                            {(memory.importance * 100).toFixed(0)}% importance
                                                        </span>
                                                    )}
                                                    {memory.tags?.length > 0 && (
                                                        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                                            <Tag style={{ width: 12, height: 12 }} />
                                                            {memory.tags.slice(0, 3).join(', ')}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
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
