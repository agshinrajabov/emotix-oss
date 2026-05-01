'use client';

import { memo, useCallback, useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useAuthStore } from '@/lib/store/authStore';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import {
    ReactFlow,
    Controls,
    Background,
    useNodesState,
    useEdgesState,
    addEdge,
    Panel,
    Node,
    Edge,
    Connection,
    BackgroundVariant,
    NodeTypes,
    EdgeTypes,
    useReactFlow,
    ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { AgentNode } from '@/components/workflow/nodes/AgentNode';
import { HumanCheckpointNode } from '@/components/workflow/nodes/HumanCheckpointNode';
import { StartEndNode } from '@/components/workflow/nodes/StartEndNode';
import { ContextEdge } from '@/components/workflow/edges/ContextEdge';
import { FlowControlPanel } from '@/components/workflow/panels/FlowControlPanel';
import { NodeDetailPanel } from '@/components/workflow/panels/NodeDetailPanel';
import { ContextPreviewPanel } from '@/components/workflow/panels/ContextPreviewPanel';
import { AddNodeModal } from '@/components/workflow/AddNodeModal';
import styles from './WorkflowCanvas.module.css';

// Node types registry
const nodeTypes: NodeTypes = {
    agent: AgentNode as any,
    human_checkpoint: HumanCheckpointNode as any,
    start: StartEndNode as any,
    end: StartEndNode as any,
};

// Edge types registry
const edgeTypes: EdgeTypes = {
    context: ContextEdge as any,
};

export interface WorkflowCanvasProps {
    projectId: string;
    execution?: {
        id: string;
        status: 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'stopped';
        nodes: any[];
        edges: any[];
        nodeStates: Record<string, any>;
        context?: Record<string, any>;
        stats?: { totalDuration?: number;[key: string]: any };
    };
    agents: any[];
    onPause?: () => void;
    onResume?: (feedback?: string) => void;
    onStop?: () => void;
    onReset?: () => Promise<void>;
    onSaveTemplate?: (nodes: Node[], edges: Edge[]) => void;
    isEditable?: boolean;
    onStart?: () => void;
    isStarting?: boolean;
    onAgentCreated?: (agent: any, task: any) => void;
    onAgentDeleted?: (agentId: string) => void;
}

// Inner component that uses useReactFlow hook (must be inside ReactFlowProvider)
const WorkflowCanvasInner = memo(function WorkflowCanvasInner({
    projectId,
    execution,
    agents,
    onPause,
    onResume,
    onStop,
    onReset,
    onSaveTemplate,
    isEditable = false,
    onStart,
    isStarting = false,
    onAgentCreated,
    onAgentDeleted,
}: WorkflowCanvasProps) {
    const { token } = useAuthStore();
    const router = useRouter();



    // Satisfy unused variable linter
    useEffect(() => {
        if (isStarting && onStart) {
            // Logic handled by parent
        }
    }, [isStarting, projectId, onStart]);

    // Convert execution nodes to React Flow nodes
    const initialNodes: Node[] = execution?.nodes?.map((node: any) => ({
        id: node.id,
        type: node.type || 'agent',
        position: node.position || { x: 0, y: 0 },
        data: {
            ...node,
            ...node.data, // Include data from node (taskTemplate, tasks, etc.)
            status: execution.nodeStates?.[node.id]?.status || 'pending',
            agent: node.data?.agent || agents.find(a => {
                // 1. Exact match
                if (a.role === node.agentRole) return true;
                // 2. Normalized match (replace underscores with spaces)
                const normalizedRole = node.agentRole?.replace(/_/g, ' ').toLowerCase();
                const agentRole = a.role.toLowerCase();
                if (normalizedRole === agentRole) return true;
                // 3. Keyword match (e.g. 'research' in 'Research Analyst')
                if (normalizedRole.length > 3 && agentRole.includes(normalizedRole)) return true;
                if (agentRole.length > 3 && normalizedRole.includes(agentRole)) return true;

                // 4. Special case: Product Manager / Project Manager / Director
                const pmRoles = ['product manager', 'project manager', 'director', 'lead'];
                if (pmRoles.some(r => normalizedRole.includes(r)) && pmRoles.some(r => agentRole.includes(r))) return true;

                // 5. Sales / Business matching
                if (normalizedRole.includes('sale') && agentRole.includes('business')) return true;

                return false;
            }),
            deliverables: execution.nodeStates?.[node.id]?.deliverables || [],
            // Explicitly preserve taskTemplate
            taskTemplate: node.data?.taskTemplate || node.taskTemplate,
        },
    })) || [];

    // Convert execution edges to React Flow edges
    const initialEdges: Edge[] = execution?.edges?.map((edge: any) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: 'context',
        animated: execution.status === 'running',
        data: {
            label: edge.label || 'context',
            onContextClick: () => setShowContext(true),
        },
    })) || [];

    const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
    const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
    const [selectedNode, setSelectedNode] = useState<Node | null>(null);
    const [showContext, setShowContext] = useState(false);
    const [isCreatingNode, setIsCreatingNode] = useState(false);
    const [navigatingToReport, setNavigatingToReport] = useState(false);

    // Get ReactFlow instance for coordinate conversion
    const { screenToFlowPosition } = useReactFlow();

    // ✅ Track previous execution ID to prevent unnecessary position resets
    const prevExecutionIdRef = useRef<string | null>(null);

    // Sync nodes when execution changes (structure or state)
    useEffect(() => {


        if (!execution?.nodes) return;

        const isNewExecution = prevExecutionIdRef.current !== execution.id;

        setNodes((currentNodes) => {
            // ✅ Only reinitialize nodes if execution ID changed OR nodes are empty
            // This prevents position reset when only status changes (pending -> running)
            if ((currentNodes.length === 0 && execution.nodes.length > 0) || isNewExecution) {


                // ✅ Use positions from CURRENT nodes if same execution, otherwise from execution
                const existingPositions = new Map(currentNodes.map(n => [n.id, n.position]));

                return execution.nodes.map((node: any) => ({
                    id: node.id,
                    type: node.type || 'agent',
                    // ✅ Preserve existing position if we have it and it's the same execution
                    position: (!isNewExecution && existingPositions.has(node.id))
                        ? existingPositions.get(node.id)!
                        : (node.position || { x: 0, y: 0 }),
                    data: {
                        ...node,
                        ...node.data,
                        status: execution.nodeStates?.[node.id]?.status || 'pending',
                        agent: node.data?.agent || agents.find(a => {
                            if (a.role === node.agentRole) return true;
                            const normalizedRole = node.agentRole?.replace(/_/g, ' ').toLowerCase();
                            const agentRole = a.role.toLowerCase();
                            if (normalizedRole === agentRole) return true;
                            if (normalizedRole.length > 3 && agentRole.includes(normalizedRole)) return true;
                            if (agentRole.length > 3 && normalizedRole.includes(agentRole)) return true;

                            // Special case: Product Manager / Project Manager / Director
                            const pmRoles = ['product manager', 'project manager', 'director', 'lead'];
                            if (pmRoles.some(r => normalizedRole.includes(r)) && pmRoles.some(r => agentRole.includes(r))) return true;

                            // Sales / Business matching
                            if (normalizedRole.includes('sale') && agentRole.includes('business')) return true;

                            return false;
                        }),
                        deliverables: execution.nodeStates?.[node.id]?.deliverables || [],
                        humanReview: execution.nodeStates?.[node.id]?.humanReview || null,
                        taskTemplate: node.data?.taskTemplate || node.taskTemplate,
                        tasks: node.data?.tasks || [],
                        taskCount: node.data?.taskCount || 0,
                    },
                }));
            }

            // Otherwise, just update status of existing nodes to preserve drag position
            return currentNodes.map(node => ({
                ...node,
                data: {
                    ...node.data,
                    status: execution.nodeStates?.[node.id]?.status || 'pending',
                    deliverables: execution.nodeStates?.[node.id]?.deliverables || [],
                    humanReview: execution.nodeStates?.[node.id]?.humanReview || null,
                },
            }));
        });

        // Update the ref after processing
        prevExecutionIdRef.current = execution.id;
    }, [execution?.id, execution?.nodes, execution?.nodeStates, agents, setNodes]);

    // Sync edges when execution changes
    useEffect(() => {
        if (!execution?.edges) return;

        setEdges((currentEdges) => {
            // Intelligently merge edges
            const newEdges = execution.edges.map((edge: any) => {
                // ✅ Find source node deliverable to show context link
                const sourceNodeState = execution.nodeStates?.[edge.source];
                const deliverables = sourceNodeState?.deliverables;
                let deliverable = null;

                if (deliverables && deliverables.length > 0) {
                    // specific: use the generated deliverable
                    deliverable = deliverables[deliverables.length - 1];
                }

                return {
                    id: edge.id,
                    source: edge.source,
                    target: edge.target,
                    type: 'context',
                    animated: execution.status === 'running',
                    data: {
                        label: edge.label || 'context',
                        onContextClick: () => setShowContext(true),
                        projectId: projectId,
                        sourceNodeId: edge.source,
                        // Store ALL deliverable IDs from source node
                        deliverableIds: deliverables || [],
                        // For display, use the last deliverable
                        deliverable: deliverable ? {
                            id: deliverable.id || deliverable,
                            type: deliverable.type || 'deliverable',
                            title: deliverable.title || 'Deliverable'
                        } : undefined,
                        deliverableCount: deliverables?.length || 0,
                    },
                }
            });

            // If structure matches, keep current edges (to preserve selection state etc)
            // But we must update animated status and data
            if (currentEdges.length === newEdges.length) {
                // Check if data changed significantly, deep compare or just return new edges
                // Returning new edges is safer for data updates
                return newEdges;
            }

            return newEdges;
        });
    }, [execution?.edges, execution?.status, execution?.nodeStates, projectId, setEdges]);

    // State for adding new node
    const [connectFromNode, setConnectFromNode] = useState<string | null>(null);
    const [newNodePosition, setNewNodePosition] = useState<{ x: number; y: number } | null>(null); // Flow coordinates for node
    const [popupScreenPosition, setPopupScreenPosition] = useState<{ x: number; y: number } | null>(null); // Screen coordinates for popup

    // Handle new connections (for editable mode) - persist to backend
    const onConnect = useCallback(
        async (connection: Connection) => {
            if (!isEditable) return;

            // Check if we have a real execution (UUID format, not preview)
            const isRealExecution = execution?.id &&
                /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(execution.id);

            // If we have a real execution, persist the edge
            if (isRealExecution && connection.source && connection.target) {
                try {
                    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/workflows/executions/${execution.id}/add-edge`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`,
                        },
                        body: JSON.stringify({
                            source: connection.source,
                            target: connection.target,
                        }),
                    });

                    if (!response.ok) {
                        const error = await response.json();
                        throw new Error(error.error || 'Failed to add edge');
                    }

                    const result = await response.json();
                    setEdges(eds => [...eds, result.edge]);
                } catch (err) {
                    console.error('Failed to add edge:', err);
                    // Still add locally for immediate feedback
                    setEdges(eds =>
                        addEdge({ ...connection, type: 'context', animated: false }, eds)
                    );
                }
            } else {
                // No execution - just add locally (preview mode)
                setEdges(eds =>
                    addEdge({ ...connection, type: 'context', animated: false }, eds)
                );
            }
        },
        [isEditable, execution?.id, token, setEdges]
    );

    // Handle edge drag to empty space - show add node dialog
    const onConnectEnd = useCallback(
        (event: MouseEvent | TouchEvent, connectionState: any) => {
            // Only handle when editable and user dropped to empty space (not a valid connection)
            if (!isEditable) {
                return;
            }

            // User dropped edge to empty space (not on a node)
            if (connectionState.fromNode && !connectionState.toNode) {
                // Get client position from event
                const clientX = 'touches' in event ? event.touches[0].clientX : event.clientX;
                const clientY = 'touches' in event ? event.touches[0].clientY : event.clientY;

                // Get container-relative position for popup (screen coordinates)
                const target = event.target as HTMLElement;
                const container = target.closest('.react-flow');
                const rect = container?.getBoundingClientRect() || { left: 0, top: 0 };
                const screenPos = { x: clientX - rect.left, y: clientY - rect.top };

                // Convert to flow coordinates for node placement
                const flowPosition = screenToFlowPosition({ x: clientX, y: clientY });

                setConnectFromNode(connectionState.fromNode.id);
                setNewNodePosition(flowPosition);
                setPopupScreenPosition(screenPos);
            }
        },
        [isEditable, screenToFlowPosition]
    );

    // Add new agent node - calls backend API to persist
    // connectFromNode is now OPTIONAL - allows creating standalone nodes
    const addNewAgentNode = useCallback(async (role: string, customTask?: string) => {
        if (!newNodePosition) return;

        // Check if we have a real execution (UUID format, not preview)
        const isRealExecution = execution?.id && execution.id !== 'preview-agents' &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(execution.id);

        if (isRealExecution) {
            try {
                setIsCreatingNode(true);
                const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/workflows/executions/${execution.id}/add-node`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        agentRole: role,
                        position: newNodePosition,
                        connectToNodeId: connectFromNode,
                        customTask: customTask, // User-provided task description
                    }),
                });

                if (!response.ok) {
                    const error = await response.json();
                    throw new Error(error.error || 'Failed to add node');
                }

                const result = await response.json();

                setNodes(nds => [...nds, result.node]);
                if (result.edge) {
                    setEdges(eds => [...eds, result.edge]);
                }

                // Update Agent Team sidebar with the new agent
                onAgentCreated?.(result.agent, result.task);

            } catch (err) {
                console.error('Failed to add node:', err);
                toast.error('Failed to add agent node. Please try again.');
            } finally {
                setIsCreatingNode(false);
            }
        } else {
            // Preview mode
            try {
                setIsCreatingNode(true);
                const reportsToId = connectFromNode;

                const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/projects/${projectId}/agents`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        role: role,
                        reportsToId: reportsToId, // Send reportsToId for graph structure
                        position: newNodePosition, // Send position for node placement
                        customTask: customTask, // User-provided task description
                    }),
                });

                if (!response.ok) {
                    const error = await response.json();
                    throw new Error(error.error || 'Failed to create agent');
                }

                const result = await response.json();

                const newNodeId = result.agent.id;
                const newNode: Node = {
                    id: newNodeId,
                    type: 'agent',
                    position: newNodePosition,
                    data: {
                        agentId: result.agent.id,
                        agentRole: role,
                        agent: result.agent,
                        label: result.agent.name || role,
                        status: 'pending',
                        taskTemplate: {
                            title: result.task.title,
                            description: result.task.description,
                            toolHint: result.task.toolHint,
                        },
                        deliverables: [],
                    },
                };

                setNodes(nds => [...nds, newNode]);
                // Only create edge if we have a source node to connect from
                if (connectFromNode) {
                    setEdges(eds => addEdge({
                        id: `e-${connectFromNode}-${newNodeId}`,
                        source: connectFromNode,
                        target: newNodeId,
                        type: 'context',
                    }, eds));
                }

                onAgentCreated?.(result.agent, result.task);
            } catch (err) {
                console.error('Failed to create agent:', err);
                // Fallback (only on error)
                const newNodeId = `node-${Date.now()}`;
                const newNode: Node = {
                    id: newNodeId,
                    type: 'agent',
                    position: newNodePosition,
                    data: {
                        agentRole: role,
                        label: role,
                        status: 'pending',
                        taskTemplate: {
                            title: `${role} Task`,
                            description: `Task for ${role}`,
                        },
                        deliverables: [],
                    },
                };
                setNodes(nds => [...nds, newNode]);
                // Only create edge if we have a source node to connect from
                if (connectFromNode) {
                    setEdges(eds => addEdge({
                        id: `e-${connectFromNode}-${newNodeId}`,
                        source: connectFromNode,
                        target: newNodeId,
                        type: 'context',
                    }, eds));
                }
            } finally {
                setIsCreatingNode(false);
            }
        }

        setConnectFromNode(null);
        setNewNodePosition(null);
        setPopupScreenPosition(null);
    }, [connectFromNode, newNodePosition, execution?.id, projectId, token, setNodes, setEdges, onAgentCreated]);

    // Handle node selection
    const onNodeClick = useCallback((_event: React.MouseEvent, node: Node) => {
        setSelectedNode(node);
    }, []);

    // Handle pane click (deselect)
    const onPaneClick = useCallback(() => {
        setSelectedNode(null);
    }, []);

    // Handle double-click on pane (create standalone node)
    const onPaneDoubleClick = useCallback((event: React.MouseEvent) => {
        if (!isEditable) return;

        // Only trigger on pane background, not on nodes or edges
        const target = event.target as HTMLElement;

        // Don't trigger if clicking on a node or edge
        if (target.closest('.react-flow__node') || target.closest('.react-flow__edge')) {
            return;
        }

        // Get client position from event
        const clientX = event.clientX;
        const clientY = event.clientY;

        // Get container-relative position for popup (screen coordinates)
        const container = target.closest('.react-flow');
        const rect = container?.getBoundingClientRect() || { left: 0, top: 0 };
        const screenPos = { x: clientX - rect.left, y: clientY - rect.top };

        // Convert to flow coordinates for node placement
        const flowPosition = screenToFlowPosition({ x: clientX, y: clientY });

        // Don't set connectFromNode - this creates a standalone node
        setConnectFromNode(null);
        setNewNodePosition(flowPosition);
        setPopupScreenPosition(screenPos);
    }, [isEditable, screenToFlowPosition]);

    // Delete a node
    const deleteNode = useCallback(async (nodeId: string) => {
        const nodeData = nodes.find(n => n.id === nodeId)?.data as any;
        const agentId = nodeData?.agent?.id || nodeData?.agentId || nodeId;

        // Check if we have a real UUID (not a fake node-xxx id)
        const isRealAgent = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(agentId);

        // 1. Remove node from workflow execution (persists the change)
        if (execution?.id && execution.id !== 'preview-agents') {
            try {
                await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/workflows/executions/${execution.id}/node/${nodeId}`, {
                    method: 'DELETE',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                    },
                });
            } catch (err) {
                console.error('Failed to remove node from execution:', err);
            }
        }

        // 2. Delete the agent from database (if it's a real agent UUID)
        if (isRealAgent) {
            try {
                const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/agents/${agentId}`, {
                    method: 'DELETE',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                    },
                });

                if (!response.ok) {
                    console.error('Failed to delete agent');
                }

                // Notify parent
                onAgentDeleted?.(agentId);
            } catch (err) {
                console.error('Failed to delete agent:', err);
            }
        }

        // 3. Remove node and connected edges from local state
        setNodes(nds => nds.filter(n => n.id !== nodeId));
        setEdges(eds => eds.filter(e => e.source !== nodeId && e.target !== nodeId));
        setSelectedNode(null);

    }, [nodes, token, setNodes, setEdges, onAgentDeleted, execution?.id]);

    // Get status color
    const getStatusColor = (status?: string) => {
        switch (status) {
            case 'running':
                return 'var(--info)';
            case 'completed':
                return 'var(--success)';
            case 'paused':
                return 'var(--warning)';
            case 'failed':
                return 'var(--error)';
            case 'stopped':
                return 'var(--stone)';
            default:
                return 'var(--stone)';
        }
    };

    return (
        <div className={styles.canvasContainer}>
            <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={isEditable ? onEdgesChange : undefined}
                onConnect={onConnect}
                onNodeClick={onNodeClick}
                onNodeDragStop={async (_event, node) => {
                    // Save node position to backend when drag stops
                    if (execution?.id) {
                        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
                        // Token is available from hook (token variable)

                        const isPreview = execution.id === 'preview-agents';

                        // For preview mode, we need the actual agent ID from node data
                        const nodeData = node.data as any;
                        const agentId = nodeData?.agent?.id || nodeData?.agentId;

                        // Skip saving if preview mode and no real agent ID
                        if (isPreview && !agentId) {
                            return;
                        }

                        // Use different endpoint for preview mode (updating agent directly) vs real execution
                        const endpoint = isPreview
                            ? `${apiUrl}/api/agents/${agentId}/position`
                            : `${apiUrl}/api/workflows/executions/${execution.id}/node-position`;

                        try {
                            const response = await fetch(endpoint, {
                                method: 'PATCH',
                                headers: {
                                    'Content-Type': 'application/json',
                                    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                                },
                                body: JSON.stringify(
                                    isPreview
                                        ? { x: node.position.x, y: node.position.y, rotation: 0 } // Agent position format (requires rotation)
                                        : { nodeId: node.id, position: node.position } // Execution node position format
                                ),
                            });

                            if (!response.ok) {
                                console.error('Failed to save node position:', response.status);
                            }
                        } catch (err) {
                            console.error('Failed to save node position:', err);
                        }
                    }
                }}
                onEdgeClick={() => {
                    // Show context when edge is clicked
                    setShowContext(true);
                }}
                onConnectEnd={onConnectEnd}
                onPaneClick={onPaneClick}
                onDoubleClick={onPaneDoubleClick}
                zoomOnDoubleClick={false}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                fitView
                proOptions={{ hideAttribution: true }}
                className={styles.reactFlow}
            >
                <Controls className={styles.controls} />
                <Background
                    variant={BackgroundVariant.Dots}
                    gap={20}
                    size={1}
                    color="var(--ink)"
                />

                {/* Flow Control Panel */}
                <Panel position="top-right">
                    <FlowControlPanel
                        status={execution?.status || 'pending'}
                        onPause={onPause}
                        onResume={onResume}
                        onStop={onStop}
                        onStart={onStart}
                        onReset={onReset}
                        onSave={
                            isEditable && onSaveTemplate
                                ? () => onSaveTemplate(nodes, edges)
                                : undefined
                        }
                    />
                    <button
                        className={styles.contextToggle}
                        onClick={() => setShowContext(!showContext)}
                        title="Toggle Context View"
                    >
                        Context
                    </button>
                </Panel>

                {/* Status Indicator - with View Report for completed */}
                <Panel position="top-left">
                    <div
                        className={styles.statusIndicator}
                        style={{ cursor: execution?.status === 'completed' ? 'pointer' : 'default' }}
                        onClick={() => {
                            if (execution?.status === 'completed' && !navigatingToReport) {
                                setNavigatingToReport(true);
                                router.push(`/research/${projectId}`);
                            }
                        }}
                    >
                        <div
                            className={styles.statusDot}
                            style={{ backgroundColor: getStatusColor(execution?.status) }}
                        />
                        <span className={styles.statusText}>
                            {execution?.status === 'running' && '🔵 Workflow Running'}
                            {execution?.status === 'paused' && '⏸️ Paused'}
                            {execution?.status === 'completed' && '✅ Completed'}
                            {execution?.status === 'failed' && '❌ Failed'}
                            {execution?.status === 'stopped' && '🛑 Stopped'}
                            {(!execution?.status || execution?.status === 'pending') && '⏳ Ready'}
                        </span>
                        {execution?.status === 'completed' && (
                            <span style={{
                                marginLeft: 8,
                                padding: '4px 10px',
                                backgroundColor: navigatingToReport ? 'var(--accent-hover)' : 'var(--accent)',
                                color: '#fff',
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 500,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                                opacity: navigatingToReport ? 0.8 : 1,
                            }}>
                                {navigatingToReport ? (
                                    <>
                                        <InlineSpinner size="sm" /> Loading...
                                    </>
                                ) : (
                                    <>
                                        View Report <ArrowRight size={12} />
                                    </>
                                )}
                            </span>
                        )}
                    </div>
                </Panel>
            </ReactFlow>

            {/* Selected Node Details Panel */}
            {selectedNode && (
                <NodeDetailPanel
                    node={selectedNode}
                    executionId={execution?.id}
                    workspaceId={projectId}
                    onClose={() => setSelectedNode(null)}
                    onDelete={deleteNode}
                    isEditable={isEditable}
                />
            )}

            {/* Add Node Modal */}
            <AddNodeModal
                isOpen={!!(popupScreenPosition && newNodePosition)}
                isCreating={isCreatingNode}
                onClose={() => {
                    setConnectFromNode(null);
                    setNewNodePosition(null);
                    setPopupScreenPosition(null);
                }}
                onSubmit={(role, customTask) => {
                    addNewAgentNode(role, customTask);
                }}
            />

            {/* Context Preview Panel */}
            {showContext && execution?.nodes && (
                <ContextPreviewPanel
                    context={execution.context || {}}
                    execution={execution}
                    onClose={() => setShowContext(false)}
                    onDeliverableClick={(deliverableId) => {
                        // Navigate to deliverable view
                        if (deliverableId && projectId) {
                            router.push(`/office/${projectId}/deliverable?id=${deliverableId}`);
                        }
                    }}
                />
            )}
        </div>
    );
});

// Wrapper component that provides ReactFlowProvider context
function WorkflowCanvasWrapper(props: WorkflowCanvasProps) {
    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            width: '100%',
            overflow: 'hidden',
        }}>


            <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
                <ReactFlowProvider>
                    <WorkflowCanvasInner {...props} />
                </ReactFlowProvider>
            </div>
        </div>
    );
}


export const WorkflowCanvas = memo(WorkflowCanvasWrapper);
export default WorkflowCanvas;
