'use client';

import { X, Database, CheckCircle, Clock, FileText, Layout, BarChart3, Image, LineChart, Code, Megaphone, Sparkles } from 'lucide-react';
import styles from './ContextPreviewPanel.module.css';

interface ContextPreviewPanelProps {
    context: any;
    execution?: {
        nodes: any[];
        nodeStates: Record<string, any>;
        context?: {
            deliverables?: any[];
            [key: string]: any;
        };
    };
    onClose: () => void;
    onDeliverableClick?: (deliverable: any) => void;
}

export const ContextPreviewPanel = ({
    execution,
    onClose,
    onDeliverableClick
}: ContextPreviewPanelProps) => {
    // Extract node states with deliverables
    const nodeResults = execution?.nodes?.map((node: any) => {
        const state = execution.nodeStates?.[node.id];

        // 1. Try to get deliverables from node ID list
        let deliverableIds: string[] = state?.deliverables || [];

        // 2. If empty, try to find them in the global context deliverables history
        if (deliverableIds.length === 0 && execution.context?.deliverables) {
            const contextDeliverables = execution.context.deliverables.filter(
                (d: any) => d.nodeId === node.id
            );
            if (contextDeliverables.length > 0) {
                deliverableIds = contextDeliverables.map((d: any) => d.deliverableId || d.id);
            }
        }

        return {
            nodeId: node.id,
            agentRole: node.agentRole || node.label,
            taskTitle: node.taskTemplate?.title || 'Task',
            status: state?.status || 'pending',
            deliverables: deliverableIds,
            result: state?.result,
        };
    }).filter((n: any) => n.status !== 'pending') || [];

    return (
        <div className={styles.panel}>
            <div className={styles.header}>
                <h3>
                    <Database size={16} /> Workflow Context
                </h3>
                <button onClick={onClose} className={styles.closeBtn}>
                    <X size={18} />
                </button>
            </div>

            <div className={styles.content}>
                {/* Agent Results as Document Cards Grid */}
                {nodeResults.length > 0 ? (
                    <div className={styles.documentGrid}>
                        {nodeResults.map((node: any) => {
                            // Determine icon based on task type
                            const taskTitle = (node.taskTitle || '').toLowerCase();
                            let IconComponent = FileText;
                            let iconClass = 'document';

                            if (taskTitle.includes('wireframe') || taskTitle.includes('ui') || taskTitle.includes('design')) {
                                IconComponent = Layout;
                                iconClass = 'wireframe';
                            } else if (taskTitle.includes('research') || taskTitle.includes('analysis')) {
                                IconComponent = BarChart3;
                                iconClass = 'report';
                            } else if (taskTitle.includes('mockup') || taskTitle.includes('prototype')) {
                                IconComponent = Image;
                                iconClass = 'design';
                            } else if (taskTitle.includes('chart') || taskTitle.includes('flow') || taskTitle.includes('analytics')) {
                                IconComponent = LineChart;
                                iconClass = 'chart';
                            } else if (taskTitle.includes('develop') || taskTitle.includes('code') || taskTitle.includes('environment')) {
                                IconComponent = Code;
                                iconClass = 'code';
                            } else if (taskTitle.includes('sales') || taskTitle.includes('pitch') || taskTitle.includes('strategy')) {
                                IconComponent = Megaphone;
                                iconClass = 'pitch';
                            } else if (taskTitle.includes('feature') || taskTitle.includes('define')) {
                                IconComponent = Sparkles;
                                iconClass = 'feature';
                            }

                            return (
                                <div
                                    key={node.nodeId}
                                    className={`${styles.documentCard} ${styles[node.status]}`}
                                    onClick={() => node.deliverables?.length > 0 && onDeliverableClick?.(node.deliverables[0])}
                                >
                                    {/* Status indicator */}
                                    <div className={`${styles.cardStatus} ${styles[node.status]}`}>
                                        {node.status === 'completed' && <CheckCircle size={10} />}
                                        {node.status === 'running' && <Clock size={10} />}
                                    </div>

                                    {/* Document icon/thumbnail */}
                                    <div className={`${styles.cardIcon} ${styles[iconClass]}`}>
                                        <IconComponent size={28} strokeWidth={1.5} />
                                    </div>

                                    {/* Task title */}
                                    <span className={styles.cardTitle}>
                                        {node.taskTitle}
                                    </span>

                                    {/* Agent role */}
                                    <span className={styles.cardAgent}>
                                        {node.agentRole}
                                    </span>

                                    {/* Deliverable count if any */}
                                    {node.deliverables?.length > 0 && (
                                        <span className={styles.cardDeliverables}>
                                            {node.deliverables.length} file{node.deliverables.length > 1 ? 's' : ''}
                                        </span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className={styles.emptyState}>
                        <Database size={32} />
                        <p>No context data yet</p>
                        <span>Agent results will appear here as they complete tasks</span>
                    </div>
                )}

                {/* Raw Context section removed - not needed for users */}
            </div>
        </div>
    );
};
