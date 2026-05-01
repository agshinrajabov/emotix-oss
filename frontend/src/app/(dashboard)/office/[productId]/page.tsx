'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { DndContext, DragEndEvent, useDroppable, useDraggable, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import { LoadingScreen, GenericAnimation, InlineSpinner } from '@/components/loading';
import {
    Users,
    ListTodo,
    Play,
    Zap,
    ArrowLeft,
    CheckCircle2,
    Circle,
    Bot,
    BarChart3,
    Palette,
    Building2,
    ShoppingCart,
    FileText,
    Plug,
    MessageCircle,
    Brain,
    ChevronRight,
    ChevronDown,
    X,
    Square,
    MessageSquare,
    Send,
    Check,
    Layout,
    Copy,
    Download,
    Maximize2,
    Trash2,
    Folder,
    BookOpen,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { DeliverablesGallery } from '@/components/deliverables/DeliverablesGallery';
import { digitalOfficeApi, DigitalOfficeData } from '@/lib/api/digitalOffice';
import { wsClient } from '@/lib/websocket';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { useAuthStore } from '@/lib/store/authStore';
import { WorkflowCanvas } from '@/components/workflow';
import { toast } from 'sonner';
import { PulseIndicator } from '@/components/pulse';
import { AnnouncementBanner } from '@/components/announcements/AnnouncementBanner';
import { LiveDeploymentBanner } from '@/components/layout/LiveDeploymentBanner';
import { OfficeWelcomeGuide } from '@/components/onboarding/OfficeWelcomeGuide';
import { motion, AnimatePresence } from 'framer-motion';
import { getStageInfo, STAGE_GROUPS, getStageGroupIndex } from '@/lib/utils/progressStageMap';

// Dashboard layout configurations
const LAYOUT_CONFIGS: Record<string, { name: string; icon: React.ReactNode; color: string }> = {
    startup_mvp: { name: 'Startup MVP', icon: <Zap style={{ width: 16, height: 16 }} />, color: '#6172F3' },
    research_lab: { name: 'Research Lab', icon: <Bot style={{ width: 16, height: 16 }} />, color: '#7C3AED' },
    design_studio: { name: 'Design Studio', icon: <Palette style={{ width: 16, height: 16 }} />, color: '#EC4899' },
    enterprise_ops: { name: 'Enterprise Ops', icon: <Building2 style={{ width: 16, height: 16 }} />, color: '#059669' },
    ecommerce_hub: { name: 'E-Commerce Hub', icon: <ShoppingCart style={{ width: 16, height: 16 }} />, color: '#EA580C' },
    content_factory: { name: 'Content Factory', icon: <FileText style={{ width: 16, height: 16 }} />, color: '#0891B2' },
};

import { useWorkflowExecution } from '@/hooks/useWorkflowExecution';
import { useResponsive } from '@/hooks/useResponsive';

// Progress banner shown above task board when a task is running
function OfficeProgressBanner({ stage, percentage, agentName, taskTitle }: {
    stage?: string;
    percentage?: number;
    agentName?: string;
    taskTitle?: string;
}) {
    const stageInfo = getStageInfo(stage);
    const groupIndex = getStageGroupIndex(stageInfo.group);

    // Inline smoothed progress (simplified — uses CSS transition for smoothing)
    const displayProgress = Math.max(percentage ?? stageInfo.estimatedProgress, 1);

    return (
        <motion.div
            initial={{ opacity: 0, y: -12, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -12, height: 0 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            style={{
                backgroundColor: 'var(--paper)',
                border: '1px solid var(--whisper)',
                borderRadius: 12,
                padding: '16px 20px',
                overflow: 'hidden',
            }}
        >
            {/* Agent + task info */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <div style={{
                    width: 28, height: 28, borderRadius: '50%',
                    backgroundColor: 'var(--accent)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0,
                }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: '#fff' }}>
                        {agentName ? agentName.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2) : 'AI'}
                    </span>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
                        {agentName || 'AI Agent'}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--stone)', marginLeft: 6 }}>
                        is working on
                    </span>
                    <span style={{
                        fontSize: 12, fontWeight: 500, color: 'var(--ink)', marginLeft: 4,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                        {taskTitle || 'your task'}
                    </span>
                </div>
            </div>

            {/* Stage stepper dots */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 10 }}>
                {STAGE_GROUPS.map((group, i) => {
                    const isCompleted = i < groupIndex;
                    const isActive = i === groupIndex;
                    return (
                        <React.Fragment key={group.key}>
                            {i > 0 && (
                                <div style={{
                                    flex: 1, height: 2,
                                    backgroundColor: isCompleted ? 'var(--accent)' : 'var(--whisper)',
                                    transition: 'background-color 0.4s ease',
                                }} />
                            )}
                            <div
                                title={group.label}
                                style={{
                                    width: 22, height: 22, borderRadius: '50%',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    backgroundColor: isCompleted || isActive ? 'var(--accent)' : 'transparent',
                                    border: `2px solid ${isCompleted || isActive ? 'var(--accent)' : 'var(--whisper)'}`,
                                    color: isCompleted || isActive ? '#fff' : 'var(--stone)',
                                    transition: 'all 0.4s ease',
                                    flexShrink: 0,
                                    fontSize: 10,
                                }}
                            >
                                {isCompleted ? <CheckCircle2 style={{ width: 10, height: 10 }} /> :
                                    <span style={{ fontSize: 9, fontWeight: 600 }}>{i + 1}</span>}
                            </div>
                        </React.Fragment>
                    );
                })}
            </div>

            {/* Friendly message */}
            <p style={{ fontSize: 12, color: 'var(--stone)', margin: '0 0 8px 0', fontStyle: 'italic' }}>
                {stageInfo.label}
            </p>

            {/* Progress bar */}
            <div style={{
                width: '100%', height: 3,
                backgroundColor: 'var(--whisper)', borderRadius: 2, overflow: 'hidden',
            }}>
                <div style={{
                    width: `${Math.min(displayProgress, 100)}%`,
                    height: '100%',
                    backgroundColor: 'var(--accent)',
                    borderRadius: 2,
                    transition: 'width 0.6s cubic-bezier(0.4, 0, 0.2, 1)',
                }} />
            </div>
        </motion.div>
    );
}

export default function DigitalOfficePage() {
    const params = useParams();
    const router = useRouter();
    const productId = params.productId as string;
    const { currentWorkspace } = useWorkspaceStore();
    const { token } = useAuthStore();

    // 📱 Responsive design hook
    const { isMobile, isTablet } = useResponsive();

    // Workflow State
    const { execution, pauseWorkflow, resumeWorkflow, stopWorkflow, refreshReference } = useWorkflowExecution(
        // We only pass ID if we have officeData
        // But since hook is top level, pass productId/officeData.project?.id logic inside hook or just ID
        // officeData is null initially. We can use productId directly if it maps to project? 
        // No, productId from URL might not be projectID (it is usually projectId in this app structure? let me check params)
        // params.productId corresponds to the project ID.
        productId
    );

    const [officeData, setOfficeData] = useState<DigitalOfficeData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [runningTaskId, setRunningTaskId] = useState<string | null>(null);
    const [runningTaskProgress, setRunningTaskProgress] = useState<{
        stage?: string;
        percentage?: number;
        message?: string;
        agentName?: string;
        taskTitle?: string;
    }>({});
    // Force canvas view
    const [viewMode] = useState<string>('canvas');

    // View Toggle Removed - Forced Canvas View

    // Task detail modal state
    const [selectedTask, setSelectedTask] = useState<any | null>(null);
    const [taskComment, setTaskComment] = useState('');
    const [savingComment, setSavingComment] = useState(false);

    // Outcomes/Achievements state
    // Outcomes state removed as it is no longer used globally
    // State for workflow starting
    const [selectedDeliverable, setSelectedDeliverable] = useState<any | null>(null);
    const [previewExecution, setPreviewExecution] = useState<any | null>(null);

    // Agent Editing State
    const [editingAgent, setEditingAgent] = useState<any | null>(null);
    const [editAgentName, setEditAgentName] = useState('');
    const [editAgentRole, setEditAgentRole] = useState('');
    const [savingAgent, setSavingAgent] = useState(false);

    // History Panel State
    const [showHistoryPanel, setShowHistoryPanel] = useState(false);

    // Chat migration banner state
    const [chatBannerDismissed, setChatBannerDismissed] = useState(() => {
        if (typeof window !== 'undefined') {
            return sessionStorage.getItem(`chat-banner-dismissed-${productId}`) === 'true';
        }
        return false;
    });

    // 🔄 Autonomous mode state
    const [autonomousPhase, setAutonomousPhase] = useState<number>(0);
    const [togglingAutonomous, setTogglingAutonomous] = useState(false);
    const [showDeliverablesGallery, setShowDeliverablesGallery] = useState(false);

    // Sticky Workflow Bar visibility state
    const [isWorkflowBarVisible, setIsWorkflowBarVisible] = useState(true);

    // 💰 Credit estimation state
    const [creditEstimate, setCreditEstimate] = useState<{
        totalEstimatedCredits: number;
        currentBalance: number;
        hasEnoughCredits: boolean;
        warningMessage?: string;
    } | null>(null);

    // Generate preview from agents when no execution exists
    useEffect(() => {
        // Skip if we already have an execution or preview
        if (execution || previewExecution) return;

        // Skip if no project data yet
        if (!officeData?.project) return;

        // Skip if no agents
        if (!officeData?.agents || officeData.agents.length === 0) return;

        // Find tasks assigned to each agent for enriched preview
        const tasksByAgent: Record<string, any[]> = {};
        if (officeData?.tasks) {
            officeData.tasks.forEach((task: any) => {
                const agentId = task.assignedTo?.id;
                if (agentId) {
                    if (!tasksByAgent[agentId]) tasksByAgent[agentId] = [];
                    tasksByAgent[agentId].push(task);
                }
            });
        }

        // Generate preview directly from agents with task information
        const nodes = officeData.agents.map((agent: any, index: number) => {
            // Get tasks for this agent
            const agentTasks = tasksByAgent[agent.id] || [];
            const primaryTask = agentTasks[0];

            return {
                id: agent.id,
                type: 'agent',
                agentRole: agent.role,
                label: agent.role,
                position: agent.position
                    ? { x: agent.position.x, y: agent.position.y }
                    : { x: 100 + (index * 500), y: 150 + (index % 2 === 0 ? 0 : 200) },
                data: {
                    agent: agent,
                    agentRole: agent.role,
                    label: agent.name || agent.role,
                    // Include task information like the real execution
                    taskTemplate: primaryTask
                        ? { title: primaryTask.title, description: primaryTask.description }
                        : { title: `${agent.role} Analysis`, description: `Analyze project from ${agent.role} perspective` },
                    // Additional task info
                    taskCount: agentTasks.length,
                    tasks: agentTasks.map((t: any) => ({
                        id: t.id,
                        title: t.title,
                        status: t.status,
                        priority: t.priority
                    }))
                }
            };
        });


        const edges: any[] = [];
        officeData.agents.forEach((agent: any, index: number) => {


            if (agent.reportsTo) {
                // Explicit connection defined by hierarchy

                edges.push({
                    id: `e-${agent.reportsTo.id}-${agent.id}`,
                    source: agent.reportsTo.id,
                    target: agent.id,
                    type: 'context',
                    label: 'context',
                    data: { label: 'context' }
                });
            } else if (index > 0) {
                // IMPORTANT: Implicit linear connection fallback
                // Only add if not the first agent and no explicit parent
                // This preserves linearity for existing/simple workflows
                const prevAgent = officeData.agents[index - 1];

                edges.push({
                    id: `e-${prevAgent.id}-${agent.id}`,
                    source: prevAgent.id,
                    target: agent.id,
                    type: 'context',
                    label: 'context',
                    data: { label: 'context' }
                });
            }
        });



        setPreviewExecution({
            id: 'preview-agents',
            status: 'pending',
            nodes,
            edges,
            nodeStates: nodes.reduce((acc: any, node: any) => ({
                ...acc,
                [node.id]: { status: 'pending' }
            }), {}),
            context: {}
        });
    }, [execution, previewExecution, officeData?.project, officeData?.agents, officeData?.tasks]);




    // Compute the effective execution for WorkflowCanvas
    const effectiveExecution = execution || previewExecution;


    // Delete confirmation state
    const [deleteConfirm, setDeleteConfirm] = useState<{ type: 'task' | 'deliverable'; id: string; title: string; deliverableType?: string } | null>(null);
    const [deleting, setDeleting] = useState(false);

    // Drag-and-drop sensors with delay activation (hold to drag, click works normally)
    const pointerSensor = useSensor(PointerSensor, {
        activationConstraint: {
            delay: 250, // 250ms delay before drag starts
            tolerance: 5, // Allow 5px movement during delay
        },
    });
    const touchSensor = useSensor(TouchSensor, {
        activationConstraint: {
            delay: 250,
            tolerance: 5,
        },
    });
    const sensors = useSensors(pointerSensor, touchSensor);

    // Track if we've already fetched to prevent duplicate 429 errors
    const hasFetchedRef = React.useRef(false);

    // Fetch office data
    useEffect(() => {
        if (!productId) return;

        // Prevent duplicate fetches (React 18 Strict Mode double-invokes effects)
        if (hasFetchedRef.current) return;
        hasFetchedRef.current = true;

        const fetchOffice = async () => {
            try {
                setLoading(true);
                const data = await digitalOfficeApi.getOffice(productId);

                // Redirect chatMode projects to the chat view
                if (data.project.chatMode) {
                    router.push(`/chat/${productId}`);
                    return;
                }

                setOfficeData(data);

                // Outcomes logic removed from dashboard
                // digitalOfficeApi.getOutcomes(productId).then(setOutcomes).catch(() => {});

                // 💰 Fetch credit estimate for workflow (only if we have a token)
                if (token) {
                    try {
                        const estimateResponse = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/workflows/executions/estimate`, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Authorization': `Bearer ${token}`,
                            },
                            body: JSON.stringify({ projectId: productId }),
                        });
                        if (estimateResponse.ok) {
                            const estimate = await estimateResponse.json();
                            setCreditEstimate(estimate);
                        }
                    } catch (e) {
                        console.warn('Failed to fetch credit estimate:', e);
                    }
                }
            } catch (err: any) {
                setError(err.message || 'Failed to load Digital Office');
            } finally {
                setLoading(false);
            }
        };

        fetchOffice();
    }, [productId, token]);

    // WebSocket for real-time updates
    useEffect(() => {
        if (!currentWorkspace) return;

        wsClient.connect(token || '');
        wsClient.joinWorkspace(currentWorkspace.id);

        const handleTaskProgress = (data: any) => {
            if (!officeData) return;
            setOfficeData(prev => {
                if (!prev) return prev;
                return {
                    ...prev,
                    tasks: prev.tasks.map(task =>
                        task.id === data.taskId
                            ? { ...task, status: data.progress?.stage === 'completed' ? 'completed' : 'in_progress' }
                            : task
                    ),
                };
            });
            // Track progress data for the running task banner
            if (data.taskId === runningTaskId || data.taskId) {
                setRunningTaskProgress(prev => ({
                    stage: data.progress?.stage || data.stage || prev.stage,
                    percentage: data.percentage ?? prev.percentage,
                    message: data.message || prev.message,
                    agentName: data.agentName || prev.agentName,
                    taskTitle: prev.taskTitle || data.taskTitle || data.message,
                }));
            }
        };

        const handleTaskCompleted = (data: any) => {
            setOfficeData(prev => {
                if (!prev) return prev;
                return {
                    ...prev,
                    tasks: prev.tasks.map(task =>
                        task.id === data.taskId || task.id === data.task?.id
                            ? { ...task, status: 'completed' }
                            : task
                    ),
                };
            });
            setRunningTaskId(null); setRunningTaskProgress({});

            // Refresh logic removed
            // digitalOfficeApi.getOutcomes(productId).then(setOutcomes).catch(console.error);
        };

        // ❌ Task failed event handler
        const handleTaskFailed = (data: any) => {
            setOfficeData(prev => {
                if (!prev) return prev;
                return {
                    ...prev,
                    tasks: prev.tasks.map(task =>
                        task.id === data.taskId
                            ? { ...task, status: data.status || 'failed', error: data.errorMessage }
                            : task
                    ),
                };
            });
            setRunningTaskId(null); setRunningTaskProgress({});

            // Show error toast with retry option
            toast.error(`Task failed: ${data.taskTitle}`, {
                description: data.errorMessage,
                action: data.isRetryable ? {
                    label: 'Retry',
                    onClick: () => handleRunTask(data.taskId),
                } : undefined,
            });
        };

        // ⚠️ Agent status change handler (for errors)
        const handleAgentStatusChange = (data: any) => {
            if (data.status === 'error') {
                toast.error('Agent encountered an error', {
                    description: data.errorMessage,
                });
            }
        };

        // 🚨 System alert handler (for quota/rate limit issues)
        const handleSystemAlert = (data: any) => {
            if (data.type === 'quota_exhausted') {
                toast.warning('System Alert', {
                    description: data.message,
                    duration: 10000,
                });
            }
        };

        // 🔄 Autonomous phase event handler
        const handleAutonomousPhaseStarted = (data: any) => {
            if (data.executionId === execution?.id) {
                setAutonomousPhase(data.phaseNumber);
                // Show toast notification
                console.log(`🔄 Autonomous Phase ${data.phaseNumber} started:`, data.newTasks);
            }
        };

        wsClient.on('task_progress', handleTaskProgress);
        wsClient.on('task_completed', handleTaskCompleted);
        wsClient.on('task_failed', handleTaskFailed);
        wsClient.on('agent_status_change', handleAgentStatusChange);
        wsClient.on('system_alert', handleSystemAlert);
        wsClient.on('workflow:autonomous_phase_started', handleAutonomousPhaseStarted);

        return () => {
            wsClient.off('task_progress', handleTaskProgress);
            wsClient.off('task_completed', handleTaskCompleted);
            wsClient.off('task_failed', handleTaskFailed);
            wsClient.off('agent_status_change', handleAgentStatusChange);
            wsClient.off('system_alert', handleSystemAlert);
            wsClient.off('workflow:autonomous_phase_started', handleAutonomousPhaseStarted);
        };
    }, [currentWorkspace, officeData, token]);

    // Run a single task
    const handleRunTask = async (taskId: string) => {
        try {
            setRunningTaskId(taskId);
            // Update UI immediately
            setOfficeData(prev => {
                if (!prev) return prev;
                return {
                    ...prev,
                    tasks: prev.tasks.map(task =>
                        task.id === taskId ? { ...task, status: 'in_progress' } : task
                    ),
                };
            });

            // Call API to run this single task
            await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/projects/tasks/${taskId}/run`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
            });
        } catch (err: any) {
            console.error('Failed to run task:', err);
            setRunningTaskId(null); setRunningTaskProgress({});
        }
    };

    // Stop a running task
    const handleStopTask = async (taskId: string) => {
        try {
            await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/projects/tasks/${taskId}/stop`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
            });

            // Update UI
            setOfficeData(prev => {
                if (!prev) return prev;
                return {
                    ...prev,
                    tasks: prev.tasks.map(task =>
                        task.id === taskId ? { ...task, status: 'pending' } : task
                    ),
                };
            });
            setRunningTaskId(null); setRunningTaskProgress({});
        } catch (err: any) {
            console.error('Failed to stop task:', err);
        }
    };

    // Delete a task
    const handleDeleteTask = async (taskId: string) => {
        try {
            setDeleting(true);
            await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/projects/tasks/${taskId}`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
            });

            // Remove task from UI
            setOfficeData(prev => {
                if (!prev) return prev;
                return {
                    ...prev,
                    tasks: prev.tasks.filter(task => task.id !== taskId),
                };
            });
            setDeleteConfirm(null);
            setSelectedTask(null);
        } catch (err: any) {
            console.error('Failed to delete task:', err);
            alert('Failed to delete task');
        } finally {
            setDeleting(false);
        }
    };

    // Delete a deliverable - routes to correct API based on type
    const handleDeleteDeliverable = async (deliverableId: string, deliverableType?: string) => {
        try {
            setDeleting(true);

            // Determine the correct API endpoint based on type
            let apiEndpoint = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/deliverables/${deliverableId}`;

            if (deliverableType === 'wireframe') {
                apiEndpoint = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/wireframes/${deliverableId}`;
            } else if (deliverableType === 'design') {
                apiEndpoint = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/designs/${deliverableId}`;
            }

            const response = await fetch(apiEndpoint, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
            });

            if (!response.ok) {
                const data = await response.json();
                throw new Error(data.error || 'Failed to delete');
            }

            // Outcome refresh removed
            // try {
            //     const outcomesData = await digitalOfficeApi.getOutcomes(productId);
            //     setOutcomes(outcomesData);
            // } catch (err) {
            //     console.log('Failed to refresh outcomes');
            // }
            setDeleteConfirm(null);
            setSelectedDeliverable(null);
        } catch (err: any) {
            console.error('Failed to delete deliverable:', err);
            alert(err.message || 'Failed to delete deliverable');
        } finally {
            setDeleting(false);
        }
    };


    // Handle drag end - update task status
    const handleDragEnd = async (event: DragEndEvent) => {
        const { active, over } = event;
        if (!over || !officeData) return;

        const taskId = active.id as string;
        const newStatus = over.id as string;
        const taskData = active.data.current as { task: any; status: string } | undefined;

        // Don't do anything if dropped on same column
        if (taskData?.status === newStatus) return;

        // Optimistic UI update
        setOfficeData(prev => {
            if (!prev) return prev;
            return {
                ...prev,
                tasks: prev.tasks.map(task =>
                    task.id === taskId ? { ...task, status: newStatus } : task
                ),
            };
        });

        // API call to persist
        try {
            await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/projects/tasks/${taskId}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({ status: newStatus }),
            });
        } catch (err) {
            console.error('Failed to update task status:', err);
            // Revert on error
            setOfficeData(prev => {
                if (!prev) return prev;
                return {
                    ...prev,
                    tasks: prev.tasks.map(task =>
                        task.id === taskId ? { ...task, status: taskData?.status || 'pending' } : task
                    ),
                };
            });
        }
    };

    // Save comment on a task
    const handleSaveComment = async () => {
        if (!selectedTask || !taskComment.trim()) return;

        try {
            setSavingComment(true);
            await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/projects/tasks/${selectedTask.id}/comment`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({ comment: taskComment }),
            });

            // Update local task with comment in result object
            setOfficeData(prev => {
                if (!prev) return prev;
                return {
                    ...prev,
                    tasks: prev.tasks.map(task =>
                        task.id === selectedTask.id
                            ? { ...task, result: { ...(task.result || {}), humanComment: taskComment } }
                            : task
                    ),
                };
            });

            // Update selected task state to reflect changes immediately without closing modal
            setSelectedTask((prev: any) => prev ? {
                ...prev,
                result: { ...(prev.result || {}), humanComment: taskComment }
            } : null);

            // Optional: you might want to keep the comment in the box or clear it. 
            // Since it's a single field, keeping it makes sense as "editing" the current comment.
            // But if we want to show it's saved, maybe show a success message or just updated state.
            // For now, let's keep it as is.
        } catch (err: any) {
            console.error('Failed to save comment:', err);
        } finally {
            setSavingComment(false);
        }
    };


    if (loading) {
        return <LoadingScreen animation={<GenericAnimation />} text="Preparing your workspace..." />;
    }

    if (error || !officeData) {
        return (
            <div style={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#f8f8f8',
                flexDirection: 'column',
                gap: 16,
            }}>
                <p style={{ color: '#dc2626', fontSize: 14 }}>{error || 'Office not found'}</p>
                <button
                    onClick={() => router.push('/')}
                    style={{
                        padding: '8px 16px',
                        backgroundColor: 'var(--accent)',
                        color: '#fff',
                        border: 'none',
                        borderRadius: 6,
                        cursor: 'pointer',
                    }}
                >
                    Go Home
                </button>
            </div>
        );
    }

    const layoutConfig = LAYOUT_CONFIGS[officeData.project.dashboardLayout] || LAYOUT_CONFIGS.startup_mvp;
    const completedTasks = officeData.tasks.filter(t => t.status === 'completed').length;

    // Generate professional title from product analysis
    const getProjectTitle = () => {
        const analysis = officeData.project.productAnalysis;
        if (analysis?.productType && analysis?.industry) {
            const type = analysis.productType.charAt(0).toUpperCase() + analysis.productType.slice(1);
            return `${type} Digital Office`;
        }
        return officeData.project.name;
    };

    return (
        <div>
            {/* Action Bar - combines project info and actions */}
            <div style={{
                backgroundColor: 'var(--paper)',
                borderBottom: '1px solid var(--whisper)',
                padding: '16px 24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                boxShadow: 'var(--shadow-sm)',
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <button
                        onClick={() => router.push('/')}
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
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <h1 style={{
                                fontSize: 18,
                                fontWeight: 600,
                                color: 'var(--ink)',
                                margin: 0,
                            }}>
                                {getProjectTitle()}
                            </h1>
                            <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '3px 10px',
                                backgroundColor: layoutConfig.color + '12',
                                color: layoutConfig.color,
                                borderRadius: 12,
                                fontSize: 11,
                                fontWeight: 500,
                            }}>
                                {layoutConfig.icon}
                                {layoutConfig.name}
                            </span>
                        </div>
                        <p style={{
                            fontSize: 12,
                            color: 'var(--text-tertiary)',
                            margin: '4px 0 0 0',
                            maxWidth: 500,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                        }}>
                            {officeData.project.description} • {officeData.agents.length} team members • {officeData.tasks.length} tasks
                        </p>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {/* Pulse Health Indicator */}
                    <PulseIndicator projectId={productId} />

                    {/* Divider */}
                    <div style={{ width: 1, height: 24, backgroundColor: 'var(--whisper)' }} />

                    {/* Deliverables Button (Secondary) */}
                    <button
                        id="office-deliverables-btn"
                        onClick={() => setShowDeliverablesGallery(true)}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '8px 16px',
                            backgroundColor: 'var(--paper)',
                            border: '1px solid var(--whisper)',
                            borderRadius: 8,
                            fontSize: 14,
                            fontWeight: 500,
                            color: 'var(--ink)',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = 'var(--accent-bg)';
                            e.currentTarget.style.borderColor = 'var(--accent)';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'var(--paper)';
                            e.currentTarget.style.borderColor = 'var(--whisper)';
                        }}
                    >
                        <Folder style={{ width: 16, height: 16, color: 'var(--accent)' }} />
                        Deliverables
                    </button>

                    {/* History Button (Tertiary) */}
                    <button
                        onClick={() => setShowHistoryPanel(true)}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '8px 16px',
                            backgroundColor: 'var(--paper)',
                            border: '1px solid var(--whisper)',
                            borderRadius: 8,
                            fontSize: 14,
                            fontWeight: 500,
                            color: 'var(--stone)',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = 'var(--surface-lv1)';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'var(--paper)';
                        }}
                    >
                        <FileText style={{ width: 16, height: 16, color: 'var(--stone)' }} />
                        History
                    </button>

                    {/* Command Center Button (Primary) */}
                    <button
                        id="office-command-center-btn"
                        onClick={() => router.push(`/office/${productId}/command-center`)}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '8px 16px',
                            backgroundColor: 'var(--accent)',
                            border: 'none',
                            borderRadius: 8,
                            fontSize: 14,
                            fontWeight: 500,
                            color: 'var(--paper)',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = 'var(--accent-hover)';
                            e.currentTarget.style.boxShadow = 'var(--shadow-md)';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'var(--accent)';
                            e.currentTarget.style.boxShadow = 'none';
                        }}
                    >
                        <Zap style={{ width: 16, height: 16 }} />
                        Command Center
                    </button>
                </div>
            </div>

            {/* Live Deployment Banner */}
            {
                officeData?.project?.websiteUrl && (
                    <LiveDeploymentBanner url={officeData.project.websiteUrl} />
                )
            }

            {/* Chat Migration Banner */}
            {!chatBannerDismissed && (
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 24px',
                    backgroundColor: 'var(--accent-bg, #f0f3ff)',
                    borderBottom: '1px solid var(--whisper)',
                }}>
                    <span style={{ fontSize: 13, color: 'var(--ink)' }}>
                        Try the new chat experience{' '}
                        <span
                            onClick={() => router.push(`/chat/${productId}`)}
                            style={{
                                color: 'var(--accent)',
                                fontWeight: 600,
                                cursor: 'pointer',
                                textDecoration: 'underline',
                            }}
                        >
                            Open Chat
                        </span>
                    </span>
                    <button
                        onClick={() => {
                            sessionStorage.setItem(`chat-banner-dismissed-${productId}`, 'true');
                            setChatBannerDismissed(true);
                        }}
                        style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            padding: 4,
                            color: 'var(--stone)',
                            display: 'flex',
                            alignItems: 'center',
                        }}
                    >
                        <X style={{ width: 14, height: 14 }} />
                    </button>
                </div>
            )}

            {/* Main Content - Fluid container */}
            <main style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : (isTablet ? '260px 1fr' : '300px 1fr'),
                gap: isMobile ? 16 : 24,
                padding: isMobile ? '16px 12px' : (isTablet ? '20px 16px' : 24),
            }}>
                {/* Left Sidebar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {/* Agent Team */}
                    <aside id="office-agent-team" style={{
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
                            <Users style={{ width: 16, height: 16, color: '#636466' }} />
                            <h2 style={{ fontSize: 14, fontWeight: 600, color: '#0f1013', margin: 0 }}>
                                Agent Team ({officeData.agents.length})
                            </h2>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {officeData.agents.map((agent: any) => (
                                <div
                                    key={agent.id}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 10,
                                        padding: '10px 12px',
                                        backgroundColor: '#f8f8f8',
                                        borderRadius: 8,
                                        cursor: 'pointer',
                                        transition: 'background-color 0.15s',
                                    }}
                                    onClick={() => {
                                        setEditingAgent(agent);
                                        setEditAgentName(agent.name || '');
                                        setEditAgentRole(agent.role || '');
                                    }}
                                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f0f0f1'}
                                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#f8f8f8'}
                                >
                                    <div style={{
                                        width: 36,
                                        height: 36,
                                        borderRadius: '50%',
                                        backgroundColor: agent.color || '#6172f3',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: '#fff',
                                        fontSize: 13,
                                        fontWeight: 600,
                                    }}>
                                        {agent.name?.split(' ').filter((n: string) => n.length > 0 && /^[a-zA-Z]/.test(n)).map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() || agent.role?.[0]?.toUpperCase() || 'AI'}
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: 13, fontWeight: 500, color: '#0f1013' }}>
                                            {agent.name}
                                        </div>
                                        <div style={{ fontSize: 11, color: '#939395' }}>
                                            {agent.role}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </aside>

                    {/* Workspace Navigation */}
                    <aside id="office-workspace-nav" style={{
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
                            <Building2 style={{ width: 16, height: 16, color: '#636466' }} />
                            <h2 style={{ fontSize: 14, fontWeight: 600, color: '#0f1013', margin: 0 }}>
                                Workspace
                            </h2>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {[
                                { id: 'integrations', name: 'Integrations', icon: <Plug style={{ width: 14, height: 14 }} />, path: `/office/${productId}/integrations` },
                                { id: 'analytics', name: 'Analytics', icon: <BarChart3 style={{ width: 14, height: 14 }} />, path: `/office/${productId}/analytics` },
                                { id: 'chat', name: 'Chat with Agents', icon: <MessageCircle style={{ width: 14, height: 14 }} />, path: `/office/${productId}/chat` },
                                { id: 'memory', name: 'Memory', icon: <Brain style={{ width: 14, height: 14 }} />, path: `/office/${productId}/memory` },
                                { id: 'knowledge', name: 'Knowledge', icon: <BookOpen style={{ width: 14, height: 14 }} />, path: `/office/${productId}/knowledge` },
                            ].map((item) => (
                                <button
                                    key={item.id}
                                    onClick={() => router.push(item.path)}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 10,
                                        padding: '10px 12px',
                                        backgroundColor: 'transparent',
                                        border: 'none',
                                        borderRadius: 8,
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        width: '100%',
                                        transition: 'background-color 0.15s',
                                    }}
                                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8f8f8'}
                                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                >
                                    <span style={{ color: '#636466' }}>{item.icon}</span>
                                    <span style={{ fontSize: 13, fontWeight: 500, color: '#0f1013' }}>
                                        {item.name}
                                    </span>
                                    <ChevronRight style={{ width: 12, height: 12, color: '#939395', marginLeft: 'auto' }} />
                                </button>
                            ))}
                        </div>
                    </aside>
                </div>

                {/* Right Column - Main Content */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
                    {/* Announcement Banner */}
                    <AnnouncementBanner />

                    {/* Progress Banner — visible when a task is running */}
                    <AnimatePresence>
                        {runningTaskId && runningTaskProgress.stage && runningTaskProgress.stage !== 'completed' && (
                            <OfficeProgressBanner
                                stage={runningTaskProgress.stage}
                                percentage={runningTaskProgress.percentage}
                                agentName={runningTaskProgress.agentName}
                                taskTitle={runningTaskProgress.taskTitle}
                            />
                        )}
                    </AnimatePresence>

                    {/* Task Board */}
                    <section style={{
                        backgroundColor: '#fff',
                        border: '1px solid #e7e7e9',
                        borderRadius: 12,
                        padding: 20,
                    }}>

                        <div id="office-task-board" style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: 20,
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <ListTodo style={{ width: 16, height: 16, color: '#636466' }} />
                                <h2 style={{ fontSize: 14, fontWeight: 600, color: '#0f1013', margin: 0 }}>
                                    Task Board
                                </h2>
                            </div>
                            <div style={{ fontSize: 12, color: '#939395' }}>
                                {completedTasks}/{officeData.tasks.length} completed
                            </div>
                        </div>

                        {/* Task Columns (Kanban) or Canvas */}
                        {viewMode === 'kanban' ? (
                            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                                <div style={{
                                    display: 'grid',
                                    gridTemplateColumns: isMobile ? '1fr' : (isTablet ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)'),
                                    gap: isMobile ? 12 : 20,
                                }}>
                                    {/* Pending */}
                                    <DroppableColumn
                                        id="pending"
                                        title={`To Do (${officeData.tasks.filter(t => t.status === 'pending').length})`}
                                        color="#636466"
                                    >
                                        {officeData.tasks
                                            .filter(t => t.status === 'pending')
                                            .map((task: any) => (
                                                <DraggableTaskCard key={task.id} task={task}>
                                                    <TaskCard
                                                        task={task}
                                                        onRun={() => handleRunTask(task.id)}
                                                        onClick={() => { setSelectedTask(task); setTaskComment(task.result?.humanComment || ''); }}
                                                        isRunning={runningTaskId === task.id}
                                                    />
                                                </DraggableTaskCard>
                                            ))}
                                    </DroppableColumn>

                                    {/* In Progress */}
                                    <DroppableColumn
                                        id="in_progress"
                                        title={`In Progress (${officeData.tasks.filter(t => t.status === 'in_progress').length})`}
                                        color="#6172f3"
                                    >
                                        {officeData.tasks
                                            .filter(t => t.status === 'in_progress')
                                            .map((task: any) => (
                                                <DraggableTaskCard key={task.id} task={task} disabled>
                                                    <TaskCard
                                                        task={task}
                                                        isRunning={true}
                                                        onClick={() => { setSelectedTask(task); setTaskComment(task.result?.humanComment || ''); }}
                                                        onStop={() => handleStopTask(task.id)}
                                                    />
                                                </DraggableTaskCard>
                                            ))}
                                    </DroppableColumn>

                                    {/* Completed */}
                                    <DroppableColumn
                                        id="completed"
                                        title={`Done (${officeData.tasks.filter(t => t.status === 'completed').length})`}
                                        color="#059669"
                                    >
                                        {officeData.tasks
                                            .filter(t => t.status === 'completed')
                                            .map((task: any) => (
                                                <DraggableTaskCard key={task.id} task={task}>
                                                    <TaskCard
                                                        task={task}
                                                        onClick={() => { setSelectedTask(task); setTaskComment(task.result?.humanComment || ''); }}
                                                    />
                                                </DraggableTaskCard>
                                            ))}
                                    </DroppableColumn>
                                </div>
                            </DndContext>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {/* Workflow Canvas - Controls moved to sticky bottom bar */}
                                <div style={{ height: 'calc(100vh - 260px)', padding: 0, borderRadius: 12, overflow: 'hidden', border: '1px solid #e7e7e9' }}>
                                    <WorkflowCanvas
                                        key={effectiveExecution?.id || 'no-execution'}
                                        projectId={productId}
                                        execution={effectiveExecution as any}
                                        agents={officeData.agents}
                                        onPause={pauseWorkflow}
                                        onResume={resumeWorkflow}
                                        onStop={stopWorkflow}
                                        onReset={async () => {
                                            // Reset workflow to pending state
                                            if (!execution?.id) return;
                                            const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/workflows/executions/${execution.id}/reset`, {
                                                method: 'POST',
                                                headers: {
                                                    'Authorization': `Bearer ${token}`,
                                                },
                                            });
                                            if (!response.ok) {
                                                throw new Error('Failed to reset workflow');
                                            }
                                            // Refresh execution state via WebSocket hook
                                            await refreshReference();
                                        }}
                                        isEditable={!execution || execution.status === 'pending' || execution.status === 'stopped' || execution.status === 'completed'} // Editable in preview mode, when stopped, or completed
                                        onStart={async () => {
                                            /* Start workflow using project's existing agents */
                                            try {
                                                const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/workflows/executions/dynamic`, {
                                                    method: 'POST',
                                                    headers: {
                                                        'Authorization': `Bearer ${token}`,
                                                        'Content-Type': 'application/json',
                                                    },
                                                    body: JSON.stringify({ projectId: productId }),
                                                });

                                                if (!response.ok) {
                                                    const errorData = await response.json();
                                                    throw new Error(errorData.error || 'Failed to start workflow');
                                                }

                                                // Refresh execution state via WebSocket hook
                                                await refreshReference();
                                            } catch (err: any) {
                                                console.error('Failed to start workflow:', err);
                                                const errorMessage = err.message || 'Failed to start workflow';

                                                // Check if it's a credit-related error
                                                if (errorMessage.toLowerCase().includes('credit') || errorMessage.toLowerCase().includes('insufficient')) {
                                                    toast.error('Insufficient Credits', {
                                                        description: (
                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                                                <span>{errorMessage}</span>
                                                                <button
                                                                    onClick={() => router.push('/settings/billing')}
                                                                    style={{
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        gap: 6,
                                                                        padding: '6px 12px',
                                                                        fontSize: 12,
                                                                        fontWeight: 500,
                                                                        color: '#fff',
                                                                        backgroundColor: 'var(--accent)',
                                                                        border: 'none',
                                                                        borderRadius: 6,
                                                                        cursor: 'pointer',
                                                                        marginTop: 4,
                                                                        width: 'fit-content',
                                                                    }}
                                                                >
                                                                    Add Credits
                                                                </button>
                                                            </div>
                                                        ),
                                                        duration: 10000,
                                                    });
                                                } else {
                                                    toast.error('Failed to Start Workflow', {
                                                        description: errorMessage,
                                                    });
                                                }
                                            }
                                        }}
                                        onAgentCreated={(agent, task) => {
                                            // Update officeData.agents with the new agent
                                            setOfficeData(prev => {
                                                if (!prev) return prev;
                                                // Check if agent already exists
                                                if (prev.agents.some((a: any) => a.id === agent.id)) {
                                                    return prev;
                                                }
                                                return {
                                                    ...prev,
                                                    agents: [...prev.agents, agent],
                                                    tasks: task ? [...prev.tasks, task] : prev.tasks,
                                                };
                                            });

                                            // Update preview incrementally to preserve existing node positions
                                            setPreviewExecution((prev: any) => {
                                                if (!prev) return prev;

                                                // Create new node with proper data structure
                                                const newNode = {
                                                    id: agent.id,
                                                    type: 'agent',
                                                    agentRole: agent.role,
                                                    label: agent.role,
                                                    position: agent.position || { x: 0, y: 0 },
                                                    data: {
                                                        agent: agent,
                                                        agentRole: agent.role,
                                                        label: agent.name || agent.role,
                                                        taskTemplate: task ? {
                                                            title: task.title,
                                                            description: task.description
                                                        } : undefined,
                                                        taskCount: task ? 1 : 0,
                                                        tasks: task ? [task] : []
                                                    }
                                                };

                                                // Create new edge if reportsTo exists
                                                const newEdge = agent.reportsTo ? {
                                                    id: `e-${agent.reportsTo.id}-${agent.id}`,
                                                    source: agent.reportsTo.id,
                                                    target: agent.id,
                                                    type: 'context',
                                                    label: 'context',
                                                    data: { label: 'context' }
                                                } : null;

                                                return {
                                                    ...prev,
                                                    nodes: [...prev.nodes, newNode],
                                                    edges: newEdge ? [...prev.edges, newEdge] : prev.edges,
                                                    nodeStates: {
                                                        ...prev.nodeStates,
                                                        [agent.id]: { status: 'pending' }
                                                    }
                                                };
                                            });
                                        }}
                                        onAgentDeleted={async (agentId) => {
                                            try {
                                                // Delete from backend
                                                await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/projects/${productId}/agents/${agentId}`, {
                                                    method: 'DELETE',
                                                    headers: {
                                                        'Authorization': `Bearer ${token}`,
                                                    },
                                                });
                                                console.log('🗑️ Agent deleted from backend', agentId);
                                            } catch (err) {
                                                console.error('Failed to delete agent from backend:', err);
                                            }

                                            // Remove agent from officeData.agents
                                            setOfficeData(prev => {
                                                if (!prev) return prev;
                                                return {
                                                    ...prev,
                                                    agents: prev.agents.filter((a: any) => a.id !== agentId),
                                                };
                                            });

                                            // Update preview incrementally to preserve positions
                                            setPreviewExecution((prev: any) => {
                                                if (!prev) return prev;
                                                return {
                                                    ...prev,
                                                    nodes: prev.nodes.filter((n: any) => n.id !== agentId),
                                                    edges: prev.edges.filter((e: any) => e.source !== agentId && e.target !== agentId),
                                                };
                                            });
                                        }}
                                    />
                                </div>
                            </div>
                        )}
                    </section>
                </div>
            </main>

            {/* History Panel - Shows all completed tasks and deliverables */}
            <AnimatePresence>
            {
                showHistoryPanel && (
                    <motion.div
                        initial={{ x: 420 }}
                        animate={{ x: 0 }}
                        exit={{ x: 420 }}
                        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                        style={{
                            position: 'fixed',
                            top: 0,
                            right: 0,
                            bottom: 0,
                            width: 420,
                            backgroundColor: 'var(--paper)',
                            boxShadow: 'var(--shadow-lg)',
                            zIndex: 1001,
                            display: 'flex',
                            flexDirection: 'column',
                        }}
                    >
                        {/* Header */}
                        <div style={{
                            padding: '16px 20px',
                            borderBottom: '1px solid var(--whisper)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <FileText style={{ width: 18, height: 18, color: 'var(--accent)' }} />
                                <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>
                                    Workflow History
                                </span>
                            </div>
                            <button
                                onClick={() => setShowHistoryPanel(false)}
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    padding: 4,
                                }}
                            >
                                <X style={{ width: 18, height: 18, color: 'var(--stone)' }} />
                            </button>
                        </div>

                        {/* Content */}
                        <div style={{ flex: 1, overflow: 'auto', padding: 20 }}>
                            {(() => {
                                // Deduplicate and sort tasks by completion date
                                const completedTasks = officeData?.tasks?.filter((t: any) => t.status === 'completed') || [];
                                const uniqueTasks = Array.from(
                                    new Map(completedTasks.map((t: any) => [t.id, t])).values()
                                ).sort((a: any, b: any) => {
                                    const dateA = new Date(a.completedAt || a.updatedAt || a.createdAt).getTime();
                                    const dateB = new Date(b.completedAt || b.updatedAt || b.createdAt).getTime();
                                    return dateB - dateA;
                                }) as any[];

                                // Group by date
                                const now = new Date();
                                const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                                const yesterday = new Date(today.getTime() - 86400000);
                                const thisWeek = new Date(today.getTime() - 7 * 86400000);

                                const groups: { [key: string]: any[] } = {
                                    'Today': [],
                                    'Yesterday': [],
                                    'This Week': [],
                                    'Earlier': [],
                                };

                                uniqueTasks.forEach((task: any) => {
                                    const taskDate = new Date(task.completedAt || task.updatedAt || task.createdAt);
                                    if (taskDate >= today) groups['Today'].push(task);
                                    else if (taskDate >= yesterday) groups['Yesterday'].push(task);
                                    else if (taskDate >= thisWeek) groups['This Week'].push(task);
                                    else groups['Earlier'].push(task);
                                });

                                if (uniqueTasks.length === 0) {
                                    return (
                                        <div style={{ textAlign: 'center', padding: 40 }}>
                                            <div style={{
                                                width: 64,
                                                height: 64,
                                                borderRadius: '50%',
                                                backgroundColor: 'var(--accent-dim)',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                margin: '0 auto 16px',
                                            }}>
                                                <FileText style={{ width: 28, height: 28, color: 'var(--accent)' }} />
                                            </div>
                                            <p style={{ color: 'var(--ink)', fontWeight: 500, margin: '0 0 4px' }}>No completed tasks yet</p>
                                            <p style={{ fontSize: 12, color: 'var(--stone)', margin: 0 }}>Run some tasks to see their results here</p>
                                        </div>
                                    );
                                }

                                return (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                                        {Object.entries(groups).map(([groupName, tasks]) => {
                                            if (tasks.length === 0) return null;
                                            return (
                                                <div key={groupName}>
                                                    <div style={{
                                                        fontSize: 11,
                                                        fontWeight: 600,
                                                        color: 'var(--text-tertiary)',
                                                        textTransform: 'uppercase',
                                                        letterSpacing: 'var(--tracking-wide)',
                                                        marginBottom: 8,
                                                        padding: '0 2px',
                                                    }}>
                                                        {groupName}
                                                    </div>
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                                        {tasks.map((task: any) => {
                                                            const agent = officeData?.agents?.find((a: any) => a.id === task.agentId);
                                                            const taskDate = new Date(task.completedAt || task.updatedAt || task.createdAt);
                                                            const timeStr = taskDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                                                            return (
                                                                <div
                                                                    key={task.id}
                                                                    onClick={() => {
                                                                        setSelectedTask(task);
                                                                        setShowHistoryPanel(false);
                                                                    }}
                                                                    style={{
                                                                        padding: 14,
                                                                        backgroundColor: 'var(--paper)',
                                                                        borderRadius: 8,
                                                                        border: '1px solid var(--whisper)',
                                                                        cursor: 'pointer',
                                                                        transition: 'all 0.2s ease',
                                                                    }}
                                                                    onMouseEnter={(e) => {
                                                                        e.currentTarget.style.backgroundColor = 'var(--accent-dim)';
                                                                        e.currentTarget.style.borderColor = 'var(--accent)';
                                                                    }}
                                                                    onMouseLeave={(e) => {
                                                                        e.currentTarget.style.backgroundColor = 'var(--paper)';
                                                                        e.currentTarget.style.borderColor = 'var(--whisper)';
                                                                    }}
                                                                >
                                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                                                                        <CheckCircle2 style={{ width: 14, height: 14, color: 'var(--success)' }} />
                                                                        <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)', flex: 1 }}>
                                                                            {task.title}
                                                                        </span>
                                                                        <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{timeStr}</span>
                                                                    </div>
                                                                    <div style={{ fontSize: 12, color: 'var(--stone)', marginBottom: task.deliverables?.length > 0 ? 8 : 0 }}>
                                                                        {agent?.name || task.assignedAgent?.name || 'AI Agent'}
                                                                        {agent?.role && <span style={{ color: 'var(--text-tertiary)' }}> ({agent.role})</span>}
                                                                    </div>
                                                                    {task.deliverables?.length > 0 && (
                                                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                                                            {task.deliverables.slice(0, 3).map((d: any, i: number) => (
                                                                                <span
                                                                                    key={i}
                                                                                    onClick={(e) => {
                                                                                        e.stopPropagation();
                                                                                        setSelectedDeliverable(d);
                                                                                        setShowHistoryPanel(false);
                                                                                    }}
                                                                                    style={{
                                                                                        fontSize: 11,
                                                                                        padding: '4px 8px',
                                                                                        backgroundColor: 'var(--success-bg)',
                                                                                        color: 'var(--success-dark)',
                                                                                        borderRadius: 4,
                                                                                        cursor: 'pointer',
                                                                                    }}
                                                                                >
                                                                                    📄 {d.title || d.type}
                                                                                </span>
                                                                            ))}
                                                                            {task.deliverables.length > 3 && (
                                                                                <span style={{ fontSize: 11, color: 'var(--text-tertiary)', padding: '4px 0' }}>
                                                                                    +{task.deliverables.length - 3} more
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                );
                            })()}
                        </div>
                    </motion.div>
                )
            }
            </AnimatePresence>

            {/* Backdrop for History Panel */}
            <AnimatePresence>
            {
                showHistoryPanel && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        onClick={() => setShowHistoryPanel(false)}
                        style={{
                            position: 'fixed',
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            backgroundColor: 'var(--backdrop)',
                            zIndex: 1000,
                        }}
                    />
                )
            }
            </AnimatePresence>

            {/* Workflow Completion Toast - Removed (handled by WorkflowCanvas) */}

            {/* Task Detail Modal */}
            {
                selectedTask && (
                    <div
                        style={{
                            position: 'fixed',
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            backgroundColor: 'rgba(0,0,0,0.5)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            zIndex: 1000,
                        }}
                        onClick={() => setSelectedTask(null)}
                    >
                        <div
                            style={{
                                backgroundColor: '#fff',
                                borderRadius: isMobile ? 8 : 12,
                                width: '100%',
                                maxWidth: isMobile ? 'calc(100vw - 24px)' : (isTablet ? 500 : 600),
                                maxHeight: isMobile ? '90vh' : '80vh',
                                overflow: 'auto',
                                boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
                            }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Modal Header */}
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: isMobile ? '12px 16px' : '16px 20px',
                                borderBottom: '1px solid #e7e7e9',
                            }}>
                                <h3 style={{ margin: 0, fontSize: isMobile ? 15 : 16, fontWeight: 600, color: '#0f1013' }}>
                                    Task Details
                                </h3>
                                <button
                                    onClick={() => setSelectedTask(null)}
                                    style={{
                                        background: 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        padding: 4,
                                        color: '#636466',
                                    }}
                                >
                                    <X style={{ width: 20, height: 20 }} />
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div style={{ padding: isMobile ? 16 : 20 }}>
                                <h4 style={{ margin: '0 0 8px 0', fontSize: 18, fontWeight: 600, color: '#0f1013' }}>
                                    {selectedTask.title}
                                </h4>

                                <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                                    <span style={{
                                        fontSize: 11,
                                        padding: '4px 8px',
                                        borderRadius: 4,
                                        backgroundColor: selectedTask.status === 'completed' ? '#dcfce7' : selectedTask.status === 'in_progress' ? '#dbeafe' : '#f3f4f6',
                                        color: selectedTask.status === 'completed' ? '#059669' : selectedTask.status === 'in_progress' ? '#6172f3' : '#636466',
                                    }}>
                                        {selectedTask.status === 'completed' ? 'Completed' : selectedTask.status === 'in_progress' ? 'In Progress' : 'Pending'}
                                    </span>
                                    {selectedTask.priority && (
                                        <span style={{
                                            fontSize: 11,
                                            padding: '4px 8px',
                                            borderRadius: 4,
                                            backgroundColor: '#fff7ed',
                                            color: selectedTask.priority === 'high' ? '#dc2626' : selectedTask.priority === 'medium' ? '#ea580c' : '#059669',
                                        }}>
                                            {selectedTask.priority?.charAt(0).toUpperCase() + selectedTask.priority?.slice(1)} Priority
                                        </span>
                                    )}
                                </div>

                                <div className="markdown-body">
                                    <ReactMarkdown
                                        remarkPlugins={[remarkGfm]}
                                        components={{
                                            p: ({ node, ...props }) => <p style={{ fontSize: '14px', color: '#636466', lineHeight: 1.6, marginBottom: '16px' }} {...props} />,
                                            h1: ({ node, ...props }) => <h1 style={{ fontSize: '16px', fontWeight: 600, color: '#0f1013', margin: '16px 0 8px', letterSpacing: '-0.02em' }} {...props} />,
                                            h2: ({ node, ...props }) => <h2 style={{ fontSize: '15px', fontWeight: 600, color: '#0f1013', margin: '16px 0 8px' }} {...props} />,
                                            h3: ({ node, ...props }) => <h3 style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013', margin: '12px 0 6px' }} {...props} />,
                                            ul: ({ node, ...props }) => <ul style={{ paddingLeft: '20px', marginBottom: '12px', color: '#636466' }} {...props} />,
                                            ol: ({ node, ...props }) => <ol style={{ paddingLeft: '20px', marginBottom: '12px', color: '#636466' }} {...props} />,
                                            li: ({ node, ...props }) => <li style={{ marginBottom: '4px', fontSize: '14px' }} {...props} />,
                                            a: ({ node, ...props }) => <a style={{ color: '#6172f3', textDecoration: 'none', fontWeight: 500 }} {...props} />,
                                            blockquote: ({ node, ...props }) => (
                                                <blockquote
                                                    style={{ borderLeft: '3px solid #e7e7e9', paddingLeft: '12px', margin: '16px 0', color: '#939395', fontStyle: 'italic' }}
                                                    {...props}
                                                />
                                            ),
                                            code: ({ node, inline, className, children, ...props }: any) => {
                                                return !inline ? (
                                                    <div style={{ position: 'relative', margin: '16px 0' }}>
                                                        <pre
                                                            style={{
                                                                padding: '12px',
                                                                borderRadius: '8px',
                                                                backgroundColor: '#f8f8f8',
                                                                border: '1px solid #e7e7e9',
                                                                overflowX: 'auto',
                                                                fontSize: '13px',
                                                                fontFamily: 'Menlo, Monaco, Consolas, "Courier New", monospace',
                                                                margin: 0,
                                                            }}
                                                            {...props}
                                                        >
                                                            <code className={className} style={{ fontFamily: 'inherit' }}>
                                                                {children}
                                                            </code>
                                                        </pre>
                                                    </div>
                                                ) : (
                                                    <code
                                                        style={{
                                                            padding: '2px 5px',
                                                            borderRadius: '4px',
                                                            backgroundColor: '#f3f4f6',
                                                            fontFamily: 'Menlo, Monaco, Consolas, "Courier New", monospace',
                                                            fontSize: '12px',
                                                            color: '#0f1013',
                                                        }}
                                                        {...props}
                                                    >
                                                        {children}
                                                    </code>
                                                );
                                            },
                                            table: ({ node, ...props }) => (
                                                <div style={{ overflowX: 'auto', marginBottom: '16px', border: '1px solid #e7e7e9', borderRadius: '8px' }}>
                                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }} {...props} />
                                                </div>
                                            ),
                                            th: ({ node, ...props }) => <th style={{ padding: '10px 12px', textAlign: 'left', borderBottom: '1px solid #e7e7e9', backgroundColor: '#f8f8f8', fontWeight: 600, color: '#0f1013' }} {...props} />,
                                            td: ({ node, ...props }) => <td style={{ padding: '10px 12px', borderBottom: '1px solid #e7e7e9', color: '#636466' }} {...props} />,
                                        }}
                                    >
                                        {(() => {
                                            // Get clean description - prioritize result summary over raw description
                                            if (selectedTask.result?.summary && typeof selectedTask.result.summary === 'string') {
                                                return selectedTask.result.summary;
                                            }
                                            if (selectedTask.description) {
                                                // If description contains JSON/code, extract useful text or use title
                                                const desc = selectedTask.description;
                                                if (desc.includes('{') && desc.includes('"')) {
                                                    // It's JSON-like, don't show it
                                                    return selectedTask.title;
                                                }
                                                // If description starts with "---", it's markdown with frontmatter
                                                if (desc.startsWith('---')) {
                                                    const lines = desc.split('\n');
                                                    const contentStart = lines.findIndex((l: string, i: number) => i > 0 && l.startsWith('---'));
                                                    if (contentStart > 0 && lines[contentStart + 1]) {
                                                        return lines.slice(contentStart + 1).join(' ').trim() || selectedTask.title;
                                                    }
                                                }
                                                return desc;
                                            }
                                            return selectedTask.title;
                                        })()}
                                    </ReactMarkdown>
                                </div>

                                {selectedTask.assignedTo && (
                                    <div style={{ marginBottom: 16 }}>
                                        <strong style={{ fontSize: 12, color: '#939395' }}>Assigned to:</strong>
                                        <div style={{ fontSize: 14, color: '#0f1013', marginTop: 4 }}>
                                            {selectedTask.assignedTo.name || selectedTask.assignedTo.role}
                                        </div>
                                    </div>
                                )}

                                {/* Action Buttons */}
                                <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
                                    {selectedTask.status === 'pending' && (
                                        <button
                                            onClick={() => { handleRunTask(selectedTask.id); setSelectedTask(null); }}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 6,
                                                padding: '8px 16px',
                                                backgroundColor: 'var(--accent)',
                                                color: '#fff',
                                                border: 'none',
                                                borderRadius: 6,
                                                cursor: 'pointer',
                                                fontSize: 13,
                                                fontWeight: 500,
                                            }}
                                        >
                                            <Play style={{ width: 14, height: 14 }} />
                                            Run Task
                                        </button>
                                    )}
                                    {selectedTask.status === 'in_progress' && (
                                        <button
                                            onClick={() => { handleStopTask(selectedTask.id); setSelectedTask(null); }}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 6,
                                                padding: '8px 16px',
                                                backgroundColor: '#dc2626',
                                                color: '#fff',
                                                border: 'none',
                                                borderRadius: 6,
                                                cursor: 'pointer',
                                                fontSize: 13,
                                                fontWeight: 500,
                                            }}
                                        >
                                            <Square style={{ width: 14, height: 14 }} />
                                            Stop Task
                                        </button>
                                    )}
                                    {/* Delete Task Button - Minimal */}
                                    <button
                                        onClick={() => setDeleteConfirm({
                                            type: 'task',
                                            id: selectedTask.id,
                                            title: selectedTask.title,
                                        })}
                                        title="Delete task"
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            width: 32,
                                            height: 32,
                                            backgroundColor: 'transparent',
                                            color: '#939395',
                                            border: 'none',
                                            borderRadius: 6,
                                            cursor: 'pointer',
                                            marginLeft: 'auto',
                                        }}
                                    >
                                        <Trash2 style={{ width: 16, height: 16 }} />
                                    </button>
                                </div>

                                {/* Human Review / Comment Section */}
                                <div style={{
                                    backgroundColor: '#f8f8f8',
                                    borderRadius: 8,
                                    padding: 16,
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                                        <MessageSquare style={{ width: 16, height: 16, color: '#636466' }} />
                                        <span style={{ fontSize: 13, fontWeight: 600, color: '#0f1013' }}>Human Review / Comment</span>
                                    </div>
                                    <textarea
                                        value={taskComment}
                                        onChange={(e) => setTaskComment(e.target.value)}
                                        placeholder="Add your review or comment for this task..."
                                        style={{
                                            width: '100%',
                                            minHeight: 100,
                                            padding: 12,
                                            border: '1px solid #e7e7e9',
                                            borderRadius: 6,
                                            fontSize: 13,
                                            resize: 'vertical',
                                            fontFamily: 'inherit',
                                            marginBottom: 12,
                                        }}
                                    />
                                    <button
                                        onClick={handleSaveComment}
                                        disabled={savingComment || !taskComment.trim() || taskComment.trim() === (selectedTask.result?.humanComment || '')}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            padding: '8px 16px',
                                            // Active=Black, Saved=Green, Invalid/Saving=Grey
                                            backgroundColor: savingComment ? '#c3c3c4' : (taskComment.trim() === (selectedTask.result?.humanComment || '') ? '#059669' : (!taskComment.trim() ? '#c3c3c4' : '#0f1013')),
                                            color: '#fff',
                                            border: 'none',
                                            borderRadius: 6,
                                            cursor: (!savingComment && taskComment.trim() && taskComment.trim() !== (selectedTask.result?.humanComment || '')) ? 'pointer' : 'default',
                                            fontSize: 13,
                                            fontWeight: 500,
                                            opacity: savingComment || !taskComment.trim() ? 0.7 : 1,
                                        }}
                                    >
                                        {savingComment ? (
                                            <InlineSpinner size="sm" />
                                        ) : taskComment.trim() === (selectedTask.result?.humanComment || '') ? (
                                            <Check style={{ width: 14, height: 14 }} />
                                        ) : (
                                            <Send style={{ width: 14, height: 14 }} />
                                        )}
                                        {savingComment ? 'Saving...' : (taskComment.trim() === (selectedTask.result?.humanComment || '') ? 'Saved' : 'Save Comment')}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Agent Edit Modal */}
            {
                editingAgent && (
                    <div
                        style={{
                            position: 'fixed',
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            backgroundColor: 'rgba(0,0,0,0.5)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            zIndex: 1000,
                        }}
                        onClick={() => setEditingAgent(null)}
                    >
                        <div
                            style={{
                                backgroundColor: '#fff',
                                borderRadius: 12,
                                width: '100%',
                                maxWidth: 400,
                                padding: 24,
                            }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <h3 style={{ margin: '0 0 20px 0', fontSize: 18, fontWeight: 600 }}>
                                Edit Agent
                            </h3>

                            {/* Agent Avatar */}
                            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
                                <div style={{
                                    width: 64,
                                    height: 64,
                                    borderRadius: '50%',
                                    backgroundColor: editingAgent.color || '#6172f3',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#fff',
                                    fontSize: 24,
                                    fontWeight: 600,
                                }}>
                                    {editAgentName?.split(' ').filter((n: string) => n.length > 0 && /^[a-zA-Z]/.test(n)).map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() || 'AI'}
                                </div>
                            </div>

                            {/* Name Field */}
                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: '#636466' }}>
                                    Name
                                </label>
                                <input
                                    type="text"
                                    value={editAgentName}
                                    onChange={(e) => setEditAgentName(e.target.value)}
                                    style={{
                                        width: '100%',
                                        padding: '10px 12px',
                                        border: '1px solid #e7e7e9',
                                        borderRadius: 6,
                                        fontSize: 14,
                                    }}
                                />
                            </div>

                            {/* Role Field */}
                            <div style={{ marginBottom: 24 }}>
                                <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: '#636466' }}>
                                    Role
                                </label>
                                <input
                                    type="text"
                                    value={editAgentRole}
                                    onChange={(e) => setEditAgentRole(e.target.value)}
                                    style={{
                                        width: '100%',
                                        padding: '10px 12px',
                                        border: '1px solid #e7e7e9',
                                        borderRadius: 6,
                                        fontSize: 14,
                                    }}
                                />
                            </div>

                            {/* Action Buttons */}
                            <div style={{ display: 'flex', gap: 12, justifyContent: 'space-between' }}>
                                <button
                                    onClick={async () => {
                                        if (!confirm('Are you sure you want to delete this agent?')) return;
                                        try {
                                            await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/agents/${editingAgent.id}`, {
                                                method: 'DELETE',
                                                headers: { 'Authorization': `Bearer ${token}` },
                                            });
                                            setEditingAgent(null);
                                            window.location.reload();
                                        } catch (err) {
                                            console.error('Failed to delete agent:', err);
                                            alert('Failed to delete agent');
                                        }
                                    }}
                                    style={{
                                        padding: '10px 16px',
                                        backgroundColor: '#fee2e2',
                                        color: '#dc2626',
                                        border: 'none',
                                        borderRadius: 6,
                                        cursor: 'pointer',
                                        fontSize: 13,
                                        fontWeight: 500,
                                    }}
                                >
                                    Delete
                                </button>
                                <div style={{ display: 'flex', gap: 8 }}>
                                    <button
                                        onClick={() => setEditingAgent(null)}
                                        style={{
                                            padding: '10px 16px',
                                            backgroundColor: '#f3f4f6',
                                            color: '#636466',
                                            border: 'none',
                                            borderRadius: 6,
                                            cursor: 'pointer',
                                            fontSize: 13,
                                            fontWeight: 500,
                                        }}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={async () => {
                                            setSavingAgent(true);
                                            try {
                                                await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/agents/${editingAgent.id}`, {
                                                    method: 'PATCH',
                                                    headers: {
                                                        'Authorization': `Bearer ${token}`,
                                                        'Content-Type': 'application/json',
                                                    },
                                                    body: JSON.stringify({ name: editAgentName, role: editAgentRole }),
                                                });
                                                setEditingAgent(null);
                                                window.location.reload();
                                            } catch (err) {
                                                console.error('Failed to update agent:', err);
                                                alert('Failed to update agent');
                                            } finally {
                                                setSavingAgent(false);
                                            }
                                        }}
                                        disabled={savingAgent}
                                        style={{
                                            padding: '10px 20px',
                                            backgroundColor: 'var(--accent)',
                                            color: '#fff',
                                            border: 'none',
                                            borderRadius: 6,
                                            cursor: savingAgent ? 'default' : 'pointer',
                                            fontSize: 13,
                                            fontWeight: 500,
                                            opacity: savingAgent ? 0.7 : 1,
                                        }}
                                    >
                                        {savingAgent ? 'Saving...' : 'Save Changes'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Deliverables Gallery Modal */}
            {
                showDeliverablesGallery && (
                    <div
                        style={{
                            position: 'fixed',
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            backgroundColor: 'rgba(0,0,0,0.5)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            zIndex: 1100,
                        }}
                        onClick={() => setShowDeliverablesGallery(false)}
                    >
                        <div
                            style={{
                                backgroundColor: '#f8f9fc',
                                borderRadius: 16,
                                width: '90%',
                                maxWidth: 1200,
                                maxHeight: '85vh',
                                display: 'flex',
                                flexDirection: 'column',
                                boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
                                overflow: 'hidden',
                            }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Modal Header */}
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '20px 24px',
                                backgroundColor: '#fff',
                                borderBottom: '1px solid #e7e7e9',
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                    <div style={{
                                        width: 40,
                                        height: 40,
                                        borderRadius: 10,
                                        backgroundColor: '#6172f310',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: '#6172f3',
                                    }}>
                                        <Folder style={{ width: 20, height: 20 }} />
                                    </div>
                                    <div>
                                        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#0f1013' }}>
                                            Project Deliverables
                                        </h3>
                                        <p style={{ margin: '2px 0 0 0', fontSize: 13, color: '#636466' }}>
                                            Everything your agents have created for this project
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setShowDeliverablesGallery(false)}
                                    style={{
                                        background: '#f3f4f6',
                                        border: 'none',
                                        cursor: 'pointer',
                                        padding: 8,
                                        borderRadius: '50%',
                                        color: '#636466',
                                        display: 'flex',
                                        transition: 'all 0.2s',
                                    }}
                                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#e5e7eb'}
                                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#f3f4f6'}
                                >
                                    <X style={{ width: 20, height: 20 }} />
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div style={{ flex: 1, padding: 24, overflowY: 'auto' }}>
                                <DeliverablesGallery projectId={officeData.project.id} masterOnly={true} />
                            </div>
                        </div>
                    </div>
                )
            }

            {/* 🎯 Sticky Workflow Bar - Autonomous Mode Controls */}
            {
                viewMode === 'canvas' && (
                    <>
                        {/* Collapsed FAB Button - Right side */}
                        <button
                            onClick={() => setIsWorkflowBarVisible(true)}
                            style={{
                                position: 'fixed',
                                bottom: 24,
                                right: 24,
                                width: 56,
                                height: 56,
                                borderRadius: 16,
                                backgroundColor: officeData?.project.isAutonomous ? '#22c55e' : '#6172f3',
                                border: 'none',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
                                zIndex: 998,
                                opacity: isWorkflowBarVisible ? 0 : 1,
                                transform: isWorkflowBarVisible ? 'scale(0.8)' : 'scale(1)',
                                pointerEvents: isWorkflowBarVisible ? 'none' : 'auto',
                                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                            }}
                        >
                            <Zap style={{ width: 24, height: 24, color: '#fff' }} />
                        </button>

                        {/* Expanded Bar - Centered */}
                        <div
                            style={{
                                position: 'fixed',
                                bottom: 24,
                                left: '50%',
                                transform: isWorkflowBarVisible
                                    ? 'translateX(-50%) scale(1)'
                                    : 'translateX(100vw) scale(0.9)',
                                zIndex: 999,
                                opacity: isWorkflowBarVisible ? 1 : 0,
                                pointerEvents: isWorkflowBarVisible ? 'auto' : 'none',
                                transition: 'all 0.35s cubic-bezier(0.4, 0, 0.2, 1)',
                            }}
                        >
                            <div
                                style={{
                                    backgroundColor: '#ffffff',
                                    borderRadius: 16,
                                    padding: '14px 20px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 20,
                                    boxShadow: '0 8px 32px rgba(0,0,0,0.12), 0 0 0 1px rgba(0,0,0,0.05)',
                                }}
                            >
                                {/* Left - Icon & Title */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                    <div style={{
                                        width: 36,
                                        height: 36,
                                        borderRadius: 10,
                                        backgroundColor: officeData?.project.isAutonomous ? '#dcfce7' : '#f3f4f6',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                    }}>
                                        <Zap style={{ width: 18, height: 18, color: officeData?.project.isAutonomous ? '#16a34a' : '#636466' }} />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                                        <span style={{ fontSize: 13, fontWeight: 600, color: '#0f1013' }}>
                                            Autonomous Workflow
                                        </span>
                                        <span style={{ fontSize: 11, color: '#939395' }}>
                                            AI executes tasks continuously
                                        </span>
                                    </div>
                                </div>

                                {/* Divider */}
                                <div style={{ width: 1, height: 32, backgroundColor: '#e7e7e9' }} />

                                {/* Credit Estimate */}
                                {creditEstimate && (
                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                        padding: '6px 12px',
                                        backgroundColor: creditEstimate.hasEnoughCredits ? '#f0fdf4' : '#fef2f2',
                                        borderRadius: 8,
                                    }}>
                                        <span style={{ fontSize: 12, color: '#374151' }}>
                                            ⚡ <strong>~{creditEstimate.totalEstimatedCredits}</strong>
                                        </span>
                                        <span style={{ fontSize: 11, color: '#6b7280' }}>
                                            / {creditEstimate.currentBalance.toFixed(0)}
                                        </span>
                                    </div>
                                )}

                                {/* Phase Indicator */}
                                {officeData?.project.isAutonomous && autonomousPhase > 0 && (
                                    <span style={{
                                        fontSize: 11,
                                        color: '#059669',
                                        fontWeight: 500,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 5,
                                        padding: '5px 10px',
                                        backgroundColor: '#dcfce7',
                                        borderRadius: 12,
                                    }}>
                                        <span style={{
                                            width: 6,
                                            height: 6,
                                            borderRadius: '50%',
                                            backgroundColor: 'var(--accent)',
                                            animation: 'pulse 2s infinite',
                                        }} />
                                        Phase {autonomousPhase}
                                    </span>
                                )}

                                {/* Divider */}
                                <div style={{ width: 1, height: 32, backgroundColor: '#e7e7e9' }} />

                                {/* 24/7 Toggle with Tooltip */}
                                <div style={{ position: 'relative' }} className="toggle-tooltip-container">
                                    <label style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                        fontSize: 12,
                                        color: '#4b5563',
                                        cursor: 'pointer',
                                    }}>
                                        <span style={{ fontWeight: 500 }}>24/7</span>
                                        <button
                                            onClick={async () => {
                                                if (!officeData) return;
                                                setTogglingAutonomous(true);
                                                try {
                                                    const result = await digitalOfficeApi.toggleAutonomous(
                                                        productId,
                                                        !officeData.project.isAutonomous,
                                                        500
                                                    );
                                                    setOfficeData(prev => prev ? {
                                                        ...prev,
                                                        project: {
                                                            ...prev.project,
                                                            isAutonomous: result.isAutonomous,
                                                            autonomousCreditBudget: result.autonomousCreditBudget
                                                        }
                                                    } : prev);
                                                } catch (err) {
                                                    console.error('Failed to toggle autonomous mode:', err);
                                                } finally {
                                                    setTogglingAutonomous(false);
                                                }
                                            }}
                                            disabled={togglingAutonomous}
                                            style={{
                                                width: 44,
                                                height: 24,
                                                borderRadius: 12,
                                                border: 'none',
                                                backgroundColor: officeData?.project.isAutonomous ? '#22c55e' : '#d1d5db',
                                                cursor: togglingAutonomous ? 'wait' : 'pointer',
                                                position: 'relative',
                                                transition: 'all 0.2s',
                                                boxShadow: officeData?.project.isAutonomous ? '0 0 8px rgba(34, 197, 94, 0.4)' : 'none',
                                            }}
                                        >
                                            <span style={{
                                                position: 'absolute',
                                                top: 2,
                                                left: officeData?.project.isAutonomous ? 22 : 2,
                                                width: 20,
                                                height: 20,
                                                borderRadius: '50%',
                                                backgroundColor: '#fff',
                                                boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
                                                transition: 'left 0.2s',
                                            }} />
                                        </button>
                                    </label>
                                    {/* Custom Tooltip */}
                                    <div
                                        className="toggle-tooltip"
                                        style={{
                                            position: 'absolute',
                                            bottom: 'calc(100% + 8px)',
                                            left: '50%',
                                            transform: 'translateX(-50%)',
                                            padding: '8px 12px',
                                            backgroundColor: '#374151',
                                            color: '#f3f4f6',
                                            fontSize: 11,
                                            fontWeight: 400,
                                            borderRadius: 6,
                                            whiteSpace: 'nowrap',
                                            opacity: 0,
                                            visibility: 'hidden',
                                            transition: 'all 0.2s ease',
                                            pointerEvents: 'none',
                                            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                                        }}
                                    >
                                        Runs agents continuously, 24 hours a day
                                        {/* Arrow */}
                                        <div style={{
                                            position: 'absolute',
                                            bottom: -4,
                                            left: '50%',
                                            transform: 'translateX(-50%) rotate(45deg)',
                                            width: 8,
                                            height: 8,
                                            backgroundColor: '#374151',
                                        }} />
                                    </div>
                                    <style jsx>{`
                                    .toggle-tooltip-container:hover .toggle-tooltip {
                                        opacity: 1 !important;
                                        visibility: visible !important;
                                    }
                                `}</style>
                                </div>

                                {/* Close/Minimize Button */}
                                <button
                                    onClick={() => setIsWorkflowBarVisible(false)}
                                    style={{
                                        width: 32,
                                        height: 32,
                                        borderRadius: 8,
                                        backgroundColor: '#f3f4f6',
                                        border: 'none',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: '#636466',
                                        marginLeft: 4,
                                        transition: 'all 0.2s',
                                    }}
                                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#e5e7eb'}
                                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#f3f4f6'}
                                >
                                    <ChevronDown style={{ width: 16, height: 16 }} />
                                </button>
                            </div>
                        </div>
                    </>
                )
            }



            {/* Deliverable Preview Modal */}
            {
                selectedDeliverable && (
                    <div
                        style={{
                            position: 'fixed',
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            backgroundColor: 'rgba(0,0,0,0.5)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            zIndex: 1100,
                        }}
                        onClick={() => setSelectedDeliverable(null)}
                    >
                        <div
                            style={{
                                backgroundColor: '#fff',
                                borderRadius: 16,
                                padding: 24,
                                width: '90%',
                                maxWidth: 800,
                                maxHeight: '85vh',
                                overflow: 'auto',
                            }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Header - Title and Close */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                    {selectedDeliverable.deliverableType === 'wireframe' && <Layout style={{ width: 20, height: 20, color: '#6172f3' }} />}
                                    {selectedDeliverable.deliverableType === 'design' && <Palette style={{ width: 20, height: 20, color: '#ea580c' }} />}
                                    {selectedDeliverable.deliverableType === 'research' && <FileText style={{ width: 20, height: 20, color: '#16a34a' }} />}
                                    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: '#0f1013' }}>
                                        {selectedDeliverable.title}
                                    </h2>
                                </div>
                                <button
                                    onClick={() => setSelectedDeliverable(null)}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        width: 32,
                                        height: 32,
                                        background: 'transparent',
                                        border: 'none',
                                        cursor: 'pointer',
                                        borderRadius: 6,
                                    }}
                                >
                                    <X style={{ width: 20, height: 20, color: '#636466' }} />
                                </button>
                            </div>

                            {/* Action Buttons Toolbar */}
                            <div style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: 8,
                                marginBottom: 20,
                                paddingBottom: 16,
                                borderBottom: '1px solid #e7e7e9',
                            }}>
                                {/* Expand - Open in full page */}
                                <button
                                    onClick={() => {
                                        localStorage.setItem('emotix_current_deliverable', JSON.stringify(selectedDeliverable));
                                        router.push(`/office/${productId}/deliverable?id=${selectedDeliverable.id}`);
                                    }}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        padding: '8px 14px',
                                        borderRadius: 6,
                                        border: '1px solid #e7e7e9',
                                        backgroundColor: '#fff',
                                        color: '#636466',
                                        fontSize: 13,
                                        fontWeight: 500,
                                        cursor: 'pointer',
                                    }}
                                >
                                    <Maximize2 style={{ width: 14, height: 14 }} />
                                    Expand
                                </button>
                                {/* Export PDF - For research documents */}
                                {selectedDeliverable.fullContent && (
                                    <button
                                        onClick={() => {
                                            const printWindow = window.open('', '_blank');
                                            if (printWindow) {
                                                printWindow.document.write(`
                                                <!DOCTYPE html>
                                                <html>
                                                <head>
                                                    <title>${selectedDeliverable.title || 'Document'}</title>
                                                    <style>
                                                        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 40px; max-width: 800px; margin: 0 auto; line-height: 1.6; }
                                                        h1 { font-size: 24px; color: #0f1013; margin-bottom: 20px; }
                                                        h2 { font-size: 18px; color: #0f1013; margin-top: 24px; margin-bottom: 12px; border-bottom: 1px solid #e7e7e9; padding-bottom: 8px; }
                                                        h3 { font-size: 15px; color: #374151; margin-top: 16px; margin-bottom: 8px; }
                                                        p { color: #374151; margin-bottom: 12px; }
                                                        ul, ol { color: #374151; margin-bottom: 12px; padding-left: 24px; }
                                                        li { margin-bottom: 6px; }
                                                        strong { color: #0f1013; }
                                                        .badge { display: inline-block; padding: 4px 12px; background: #f0f0f1; border-radius: 4px; font-size: 12px; color: #636466; margin-bottom: 16px; }
                                                        @media print { body { padding: 20px; } }
                                                    </style>
                                                </head>
                                                <body>
                                                    <h1>${selectedDeliverable.title || 'Document'}</h1>
                                                    <div class="badge">${selectedDeliverable.type || 'Document'}</div>
                                                    <div>${selectedDeliverable.fullContent.replace(/\n/g, '<br>').replace(/#{1,3}\s+(.+)/g, '<h2>$1</h2>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/^- (.+)/gm, '<li>$1</li>')}</div>
                                                </body>
                                                </html>
                                            `);
                                                printWindow.document.close();
                                                printWindow.print();
                                            }
                                        }}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            padding: '8px 14px',
                                            borderRadius: 6,
                                            border: '1px solid #0f1013',
                                            backgroundColor: '#0f1013',
                                            color: '#fff',
                                            fontSize: 13,
                                            fontWeight: 500,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <Download style={{ width: 14, height: 14 }} />
                                        Export PDF
                                    </button>
                                )}
                                {/* Copy for Figma - Only for wireframes and designs */}
                                {(selectedDeliverable.deliverableType === 'wireframe' || selectedDeliverable.deliverableType === 'design') && selectedDeliverable.content && (
                                    <button
                                        onClick={() => {
                                            let svgContent = selectedDeliverable.content || '';
                                            if (svgContent.startsWith('data:image/svg+xml;base64,')) {
                                                try {
                                                    const base64Data = svgContent.split(',')[1];
                                                    svgContent = atob(base64Data);
                                                } catch (e) {
                                                    console.error('Failed to decode SVG:', e);
                                                }
                                            }
                                            navigator.clipboard.writeText(svgContent).then(() => {
                                                alert('Copied! Paste into Figma (Cmd/Ctrl+V)');
                                            }).catch(() => {
                                                alert('Failed to copy to clipboard');
                                            });
                                        }}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            padding: '8px 14px',
                                            borderRadius: 6,
                                            border: '1px solid #6172f3',
                                            backgroundColor: '#f8f9ff',
                                            color: '#6172f3',
                                            fontSize: 13,
                                            fontWeight: 500,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <Copy style={{ width: 14, height: 14 }} />
                                        Copy for Figma
                                    </button>
                                )}
                                {/* Delete - Minimal icon button */}
                                <button
                                    onClick={() => setDeleteConfirm({
                                        type: 'deliverable',
                                        id: selectedDeliverable.id,
                                        title: selectedDeliverable.title,
                                        deliverableType: selectedDeliverable.deliverableType || selectedDeliverable.type,
                                    })}
                                    title="Delete deliverable"
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        width: 32,
                                        height: 32,
                                        backgroundColor: 'transparent',
                                        color: '#939395',
                                        border: 'none',
                                        borderRadius: 6,
                                        cursor: 'pointer',
                                        marginLeft: 'auto',
                                    }}
                                >
                                    <Trash2 style={{ width: 16, height: 16 }} />
                                </button>
                            </div>

                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
                                <span style={{
                                    fontSize: 12,
                                    padding: '4px 10px',
                                    backgroundColor: selectedDeliverable.deliverableType === 'wireframe' ? '#f8f9ff' :
                                        selectedDeliverable.deliverableType === 'design' ? '#fff7ed' : '#f0fdf4',
                                    borderRadius: 4,
                                    color: '#636466',
                                }}>
                                    {selectedDeliverable.deliverableType}
                                </span>
                                {selectedDeliverable.deviceType && (
                                    <span style={{ fontSize: 12, padding: '4px 10px', backgroundColor: '#f0f0f1', borderRadius: 4, color: '#636466' }}>
                                        {selectedDeliverable.deviceType}
                                    </span>
                                )}
                                {selectedDeliverable.style && (
                                    <span style={{ fontSize: 12, padding: '4px 10px', backgroundColor: '#f0f0f1', borderRadius: 4, color: '#636466' }}>
                                        {selectedDeliverable.style}
                                    </span>
                                )}
                            </div>

                            {/* SVG Content Render */}
                            {selectedDeliverable.content && (
                                <div style={{
                                    backgroundColor: '#f8f8f8',
                                    borderRadius: 8,
                                    padding: 16,
                                    marginBottom: 16,
                                    border: '1px solid #e7e7e9',
                                    overflow: 'auto',
                                }}>
                                    <div
                                        style={{
                                            display: 'flex',
                                            justifyContent: 'center',
                                        }}
                                        dangerouslySetInnerHTML={{
                                            __html: selectedDeliverable.content.replace(
                                                /<svg /,
                                                '<svg style="width: 100%; height: auto; max-width: 100%;" '
                                            )
                                        }}
                                    />
                                </div>
                            )}

                            {/* Summary (for research) */}
                            {selectedDeliverable.summary && (
                                <div style={{ marginBottom: 16 }}>
                                    <div style={{ fontSize: 12, fontWeight: 500, color: '#636466', marginBottom: 8 }}>Summary</div>
                                    <p style={{ fontSize: 14, color: '#0f1013', margin: 0, lineHeight: 1.6 }}>
                                        {selectedDeliverable.summary}
                                    </p>
                                </div>
                            )}

                            {/* Full Content (for professional documents) - Styled View */}
                            {selectedDeliverable.fullContent && (
                                <div style={{ marginBottom: 16 }}>
                                    {/* Parse and render styled document */}
                                    <StyledDocumentContent content={selectedDeliverable.fullContent} />
                                </div>
                            )}

                            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
                                <button
                                    onClick={() => setSelectedDeliverable(null)}
                                    style={{
                                        flex: 1,
                                        padding: '10px 16px',
                                        backgroundColor: '#0f1013',
                                        color: '#fff',
                                        border: 'none',
                                        borderRadius: 8,
                                        cursor: 'pointer',
                                        fontSize: 13,
                                        fontWeight: 500,
                                    }}
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Delete Confirmation Modal */}
            {
                deleteConfirm && (
                    <div style={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(0,0,0,0.5)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 1200,
                    }}>
                        <div style={{
                            backgroundColor: '#fff',
                            borderRadius: 12,
                            padding: 24,
                            maxWidth: 400,
                            width: '90%',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                                <div style={{
                                    width: 40,
                                    height: 40,
                                    borderRadius: '50%',
                                    backgroundColor: '#fef2f2',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}>
                                    <Trash2 style={{ width: 20, height: 20, color: '#dc2626' }} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: '#0f1013' }}>
                                        Delete {deleteConfirm.type === 'task' ? 'Task' : 'Deliverable'}?
                                    </h3>
                                </div>
                            </div>
                            <p style={{ fontSize: 14, color: '#636466', margin: '0 0 16px 0', lineHeight: 1.5 }}>
                                Are you sure you want to delete <strong>&quot;{deleteConfirm.title}&quot;</strong>?
                                {deleteConfirm.type === 'task' && ' This will also delete all associated deliverables.'}
                                {' '}This action cannot be undone.
                            </p>
                            <div style={{ display: 'flex', gap: 10 }}>
                                <button
                                    onClick={() => setDeleteConfirm(null)}
                                    disabled={deleting}
                                    style={{
                                        flex: 1,
                                        padding: '10px 16px',
                                        backgroundColor: '#f0f0f1',
                                        color: '#0f1013',
                                        border: 'none',
                                        borderRadius: 8,
                                        cursor: 'pointer',
                                        fontSize: 13,
                                        fontWeight: 500,
                                    }}
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={() => {
                                        if (deleteConfirm.type === 'task') {
                                            handleDeleteTask(deleteConfirm.id);
                                        } else {
                                            handleDeleteDeliverable(deleteConfirm.id, deleteConfirm.deliverableType);
                                        }
                                    }}
                                    disabled={deleting}
                                    style={{
                                        flex: 1,
                                        padding: '10px 16px',
                                        backgroundColor: '#dc2626',
                                        color: '#fff',
                                        border: 'none',
                                        borderRadius: 8,
                                        cursor: deleting ? 'wait' : 'pointer',
                                        fontSize: 13,
                                        fontWeight: 500,
                                        opacity: deleting ? 0.7 : 1,
                                    }}
                                >
                                    {deleting ? 'Deleting...' : 'Delete'}
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }
            <OfficeWelcomeGuide />
        </div >
    );
}

// Styled Document Content - Renders markdown as beautiful styled sections
function StyledDocumentContent({ content }: { content: string }) {
    // Parse content into sections
    const sections = React.useMemo(() => {
        const lines = content.split('\n');
        const result: Array<{ heading: string; items: string[]; type: string }> = [];
        let currentSection: { heading: string; items: string[]; type: string } | null = null;

        for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || trimmed === '---' || trimmed.startsWith('*Generated:')) continue;

            // Check for heading
            const headingMatch = trimmed.match(/^#{1, 3}\s+(.+)$/);
            if (headingMatch) {
                if (currentSection && currentSection.items.length > 0) {
                    result.push(currentSection);
                }
                const heading = headingMatch[1].replace(/[#*_]/g, '').trim();
                currentSection = {
                    heading,
                    items: [],
                    type: categorizeHeading(heading),
                };
                continue;
            }

            if (currentSection && !trimmed.startsWith('**📋')) {
                currentSection.items.push(trimmed);
            }
        }

        if (currentSection && currentSection.items.length > 0) {
            result.push(currentSection);
        }

        // Remove duplicates and filter out Table of Contents
        return result
            .filter((s, i, arr) => i === arr.findIndex(x => x.heading === s.heading))
            .filter(s => !s.heading.toLowerCase().includes('table of contents'));
    }, [content]);

    const sectionColors: Record<string, { bg: string; border: string; icon: string }> = {
        summary: { bg: '#f8f9ff', border: '#e0e7ff', icon: '#6172f3' },
        goals: { bg: '#fef3c7', border: '#fcd34d', icon: '#d97706' },
        action: { bg: '#f0fdf4', border: '#bbf7d0', icon: '#16a34a' },
        content: { bg: '#ffffff', border: '#e7e7e9', icon: '#636466' },
    };

    return (
        <div style={{ maxHeight: 500, overflow: 'auto' }}>
            {sections.map((section, idx) => {
                const colors = sectionColors[section.type] || sectionColors.content;
                return (
                    <div key={idx} style={{
                        marginBottom: 16,
                        backgroundColor: colors.bg,
                        borderRadius: 10,
                        border: `1px solid ${colors.border}`,
                        overflow: 'hidden',
                    }}>
                        {/* Section Header */}
                        <div style={{
                            padding: '12px 16px',
                            borderBottom: `1px solid ${colors.border}`,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                        }}>
                            <span style={{
                                width: 8,
                                height: 8,
                                borderRadius: '50%',
                                backgroundColor: colors.icon
                            }} />
                            <span style={{ fontSize: 14, fontWeight: 600, color: '#0f1013' }}>
                                {section.heading}
                            </span>
                        </div>

                        {/* Section Content */}
                        <div style={{ padding: '12px 16px' }}>
                            {section.items.map((item, i) => {
                                const numbered = item.match(/^(\d+)\.\s+(.+)$/);
                                const bullet = item.startsWith('- ') || item.startsWith('• ');
                                const bold = item.match(/^\*\*(.+?)\*\*:?\s*(.*)$/);

                                if (numbered) {
                                    return (
                                        <div key={i} style={{ display: 'flex', gap: 10, marginBottom: 8 }}>
                                            <span style={{
                                                width: 20,
                                                height: 20,
                                                borderRadius: '50%',
                                                backgroundColor: colors.icon,
                                                color: '#fff',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                fontSize: 11,
                                                fontWeight: 600,
                                                flexShrink: 0,
                                            }}>
                                                {numbered[1]}
                                            </span>
                                            <span style={{ fontSize: 13, color: '#374151', lineHeight: 1.5 }}>
                                                {formatInlineBold(numbered[2])}
                                            </span>
                                        </div>
                                    );
                                }

                                if (bullet) {
                                    const bulletText = item.replace(/^[-•]\s+/, '');
                                    return (
                                        <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 6, paddingLeft: 2 }}>
                                            <span style={{ color: colors.icon, fontWeight: 700 }}>•</span>
                                            <span style={{ fontSize: 13, color: '#374151', lineHeight: 1.5 }}>
                                                {formatInlineBold(bulletText)}
                                            </span>
                                        </div>
                                    );
                                }

                                if (bold) {
                                    return (
                                        <div key={i} style={{ marginBottom: 8 }}>
                                            <span style={{ fontWeight: 600, color: '#0f1013', fontSize: 13 }}>
                                                {bold[1]}:
                                            </span>
                                            {bold[2] && <span style={{ fontSize: 13, color: '#374151', marginLeft: 4 }}>{bold[2]}</span>}
                                        </div>
                                    );
                                }

                                if (item.trim()) {
                                    return (
                                        <p key={i} style={{ margin: '0 0 8px 0', fontSize: 13, color: '#374151', lineHeight: 1.6 }}>
                                            {formatInlineBold(item)}
                                        </p>
                                    );
                                }
                                return null;
                            })}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

function categorizeHeading(heading: string): string {
    const lower = heading.toLowerCase();
    if (lower.includes('summary') || lower.includes('overview') || lower.includes('introduction') || lower.includes('executive')) return 'summary';
    if (lower.includes('goal') || lower.includes('objective') || lower.includes('target')) return 'goals';
    if (lower.includes('action') || lower.includes('next') || lower.includes('todo') || lower.includes('conclusion') || lower.includes('recommendation')) return 'action';
    return 'content';
}

// Format inline bold **text** to styled spans
function formatInlineBold(text: string): React.ReactNode {
    // Split text by **bold** patterns
    const parts = text.split(/\*\*(.+?)\*\*/g);

    if (parts.length === 1) {
        // No bold formatting found
        return text;
    }

    return parts.map((part, index) => {
        // Odd indices are the bold content (captured groups)
        if (index % 2 === 1) {
            return (
                <strong key={index} style={{ fontWeight: 600, color: '#0f1013' }}>
                    {part}
                </strong>
            );
        }
        return part;
    });
}

// Task Card Component with description, run button, stop button, and click to open
function TaskCard({ task, onRun, onClick, onStop, isRunning }: {
    task: any;
    onRun?: () => void;
    onClick?: () => void;
    onStop?: () => void;
    isRunning?: boolean
}) {
    const statusIcons: Record<string, React.ReactNode> = {
        pending: <Circle style={{ width: 14, height: 14, color: '#939395' }} />,
        in_progress: <InlineSpinner size="sm" />,
        completed: <CheckCircle2 style={{ width: 14, height: 14, color: '#059669' }} />,
    };
    const statusIcon = statusIcons[task.status as string] || <Circle style={{ width: 14, height: 14, color: '#939395' }} />;

    const priorityColors: Record<string, string> = {
        high: '#dc2626',
        medium: '#ea580c',
        low: '#059669',
    };

    const priorityLabels: Record<string, string> = {
        high: 'High',
        medium: 'Medium',
        low: 'Low',
    };

    return (
        <div
            onClick={onClick}
            style={{
                padding: '14px',
                backgroundColor: task.status === 'in_progress' ? '#f8f9ff' : '#f8f8f8',
                borderRadius: 10,
                border: task.status === 'in_progress' ? '1px solid #6172f3' : '1px solid #e7e7e9',
                cursor: onClick ? 'pointer' : 'default',
                transition: 'box-shadow 0.15s',
            }}
            onMouseEnter={(e) => { if (onClick) e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.08)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'none'; }}
        >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                {statusIcon}
                <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: '#0f1013', marginBottom: 4 }}>
                        {task.title}
                    </div>
                    {task.description && (
                        <div style={{
                            fontSize: 11,
                            color: '#636466',
                            marginBottom: 8,
                            lineHeight: 1.4,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                        }}>
                            {task.description}
                        </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {task.assignedTo && (
                                <span style={{
                                    fontSize: 10,
                                    color: '#939395',
                                    backgroundColor: '#fff',
                                    padding: '2px 6px',
                                    borderRadius: 4,
                                    border: '1px solid #e7e7e9',
                                }}>
                                    {task.assignedTo.name || task.assignedTo.role}
                                </span>
                            )}
                            <span style={{
                                fontSize: 10,
                                color: priorityColors[task.priority] || '#939395',
                                fontWeight: 500,
                            }}>
                                {priorityLabels[task.priority] || task.priority}
                            </span>
                        </div>

                        <div style={{ display: 'flex', gap: 6 }} onClick={(e) => e.stopPropagation()}>
                            {/* Run Button for pending tasks */}
                            {task.status === 'pending' && onRun && (
                                <button
                                    onClick={onRun}
                                    disabled={isRunning}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 4,
                                        padding: '4px 8px',
                                        backgroundColor: 'var(--accent)',
                                        color: '#fff',
                                        border: 'none',
                                        borderRadius: 4,
                                        cursor: isRunning ? 'not-allowed' : 'pointer',
                                        fontSize: 10,
                                        fontWeight: 500,
                                    }}
                                >
                                    {isRunning ? (
                                        <InlineSpinner size="sm" />
                                    ) : (
                                        <Play style={{ width: 10, height: 10 }} />
                                    )}
                                    Run
                                </button>
                            )}

                            {/* Stop Button for in_progress tasks */}
                            {task.status === 'in_progress' && onStop && (
                                <button
                                    onClick={onStop}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 4,
                                        padding: '4px 8px',
                                        backgroundColor: '#dc2626',
                                        color: '#fff',
                                        border: 'none',
                                        borderRadius: 4,
                                        cursor: 'pointer',
                                        fontSize: 10,
                                        fontWeight: 500,
                                    }}
                                >
                                    <Square style={{ width: 10, height: 10 }} />
                                    Stop
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// Droppable Column wrapper for task status columns
function DroppableColumn({ id, title, color, children }: {
    id: string;
    title: string;
    color: string;
    children: React.ReactNode
}) {
    const { setNodeRef, isOver } = useDroppable({ id });

    return (
        <div ref={setNodeRef}>
            <div style={{
                fontSize: 12,
                fontWeight: 600,
                color: color,
                marginBottom: 12,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
            }}>
                {title}
            </div>
            <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                minHeight: 100,
                padding: 8,
                borderRadius: 8,
                backgroundColor: isOver ? '#f0f4ff' : 'transparent',
                border: isOver ? '2px dashed #6172f3' : '2px dashed transparent',
                transition: 'all 0.2s ease',
            }}>
                {children}
            </div>
        </div>
    );
}

// Draggable wrapper for TaskCard
function DraggableTaskCard({ task, children, disabled }: {
    task: any;
    children: React.ReactNode;
    disabled?: boolean;
}) {
    const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
        id: task.id,
        data: { task, status: task.status },
        disabled: disabled,
    });

    const style = {
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        opacity: isDragging ? 0.5 : 1,
        cursor: disabled ? 'default' : (isDragging ? 'grabbing' : 'grab'),
    };

    return (
        <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
            {children}
        </div>
    );
}
